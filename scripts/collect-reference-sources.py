"""Collect source material in a local review file, separate from published cards."""
import argparse
import html.parser
import json
import re
import time
import urllib.error
import urllib.parse
import urllib.request
import urllib.robotparser
from functools import lru_cache
from pathlib import Path


ROOT = Path(__file__).resolve().parent.parent
CATALOG = ROOT / 'src/data/dndsu'
HOSTS = {'dnd.su', '5e14.dnd.su', 'next.dnd.su'}
USER_AGENT = 'CharacterForgeReference'
VOID = set('area base br col embed hr img input link meta param source track wbr'.split())
BLOCKS = set('address article blockquote br dd div dl dt h1 h2 h3 h4 h5 hr li ol p section table td th tr ul'.split())


class ArticleParser(html.parser.HTMLParser):
    def __init__(self, subclass_name=None, anchor=None):
        super().__init__()
        self.stack = []
        self.blocks = {}
        self.capture = None
        self.subclass_name = subclass_name
        self.anchor = anchor
        self.anchor_seen = False

    def handle_starttag(self, tag, attributes):
        attrs = dict(attributes)
        if tag in BLOCKS and self.capture is not None:
            self.capture[2].append('\n')
        if tag not in VOID:
            self.stack.append(tag)
        if self.capture is not None:
            return
        if self.subclass_name is not None:
            classes = (attrs.get('class') or '').split()
            if tag == 'h2':
                self.anchor_seen = False
            if self.anchor and attrs.get('id') == self.anchor and 'h2' in self.stack:
                self.anchor_seen = True
            if tag == 'div' and self.anchor_seen and 'hide-wrapper' in classes:
                self.capture = ('subclass', len(self.stack), [])
                self.anchor_seen = False
            if tag == 'div' and 'class__subclass__holder' in classes and (attrs.get('data-title') or '').strip() == self.subclass_name:
                self.capture = ('subclass', len(self.stack), [])
        else:
            prop = attrs.get('itemprop', '')
            if tag in {'div', 'section', 'article'} and prop in {'description', 'articleBody'}:
                self.capture = (prop, len(self.stack), [])

    def handle_endtag(self, tag):
        if tag not in self.stack:
            return
        depth = len(self.stack) - self.stack[::-1].index(tag)
        if self.capture is not None:
            prop, start, parts = self.capture
            if depth <= start:
                lines = (' '.join(line.split()) for line in ''.join(parts).splitlines())
                text = '\n'.join(line for line in lines if line)
                if text:
                    self.blocks.setdefault(prop, []).append(text)
                self.capture = None
            elif tag in BLOCKS:
                parts.append('\n')
        del self.stack[depth - 1:]

    def handle_data(self, data):
        if self.capture is not None and not any(tag in self.stack for tag in ('script', 'style')):
            self.capture[2].append(data)


def source_body(html, subclass_name=None, anchor=None):
    parser = ArticleParser(subclass_name, anchor)
    parser.feed(html)
    parser.close()
    for prop in ('subclass',) if subclass_name is not None else ('description', 'articleBody'):
        blocks = parser.blocks.get(prop, [])
        if len(blocks) == 1:
            return blocks[0]
        if blocks:
            return None
    return None


def source_url(url):
    parsed = urllib.parse.urlsplit(url)
    if parsed.scheme != 'https' or parsed.netloc not in HOSTS or parsed.query or parsed.fragment:
        raise ValueError('Нужен прямой HTTPS-адрес карточки dnd.su')
    return parsed


class ReferenceRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        source_url(newurl)
        return super().redirect_request(req, fp, code, msg, headers, newurl)


class SourceClient:
    def __init__(self):
        self.opener = urllib.request.build_opener(ReferenceRedirect())
        self.robots = {}
        self.previous_request = 0

    def request(self, url):
        delay = 1.5 - (time.monotonic() - self.previous_request)
        if delay > 0:
            time.sleep(delay)
        self.previous_request = time.monotonic()
        request = urllib.request.Request(url, headers={'User-Agent': USER_AGENT})
        with self.opener.open(request, timeout=20) as response:
            content = response.read(2_000_001)
            if len(content) > 2_000_000:
                raise ValueError('Ответ больше 2 МБ')
            return content.decode(response.headers.get_content_charset() or 'utf-8')

    @lru_cache(maxsize=8)
    def get(self, url):
        host = source_url(url).hostname
        if host not in self.robots:
            robots_url = f'https://{host}/robots.txt'
            rules = urllib.robotparser.RobotFileParser(robots_url)
            rules.parse(self.request(robots_url).splitlines())
            self.robots[host] = rules
        if not self.robots[host].can_fetch(USER_AGENT, url):
            raise ValueError('Карточка закрыта в robots.txt')
        return self.request(url)


def records(edition, section):
    if section in {'species', 'backgrounds', 'feats'}:
        return json.loads((CATALOG / f'origins{edition}.json').read_text(encoding='utf-8'))[section]
    if section == 'classes':
        entries = json.loads((CATALOG / 'classes-index.json').read_text(encoding='utf-8'))
        return [entry for entry in entries if str(entry['edition']) == edition]
    result = json.loads((CATALOG / f'{section}{edition}.json').read_text(encoding='utf-8'))
    if (edition, section) == ('2014', 'spells'):
        result += json.loads((CATALOG / 'spells2014-homebrew.json').read_text(encoding='utf-8'))
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('edition', choices=['2014', '2024'])
    parser.add_argument('section', choices=['spells', 'items', 'species', 'backgrounds', 'feats', 'classes', 'subclasses'])
    parser.add_argument('output', type=Path)
    parser.add_argument('--limit', type=int, default=12)
    parser.add_argument('--start', type=int, default=0)
    parser.add_argument('--skip-srd', action='store_true', help='Пропустить заклинания, для которых в проекте уже есть текст SRD')
    args = parser.parse_args()
    if args.limit < 1 or args.start < 0:
        parser.error('--limit должен быть положительным, --start неотрицательным')
    output = args.output.resolve()
    if output.is_relative_to(ROOT):
        parser.error('Файл для проверки источников должен находиться вне репозитория')
    published = ROOT / f'public/reference-details/{args.edition}/{args.section}.json'
    existing = json.loads(published.read_text(encoding='utf-8'))
    spell_ids = {}
    srd = set()
    if args.section == 'spells':
        aliases = json.loads((CATALOG / 'spell-aliases.json').read_text(encoding='utf-8'))
        spell_ids = {alias: canonical for canonical, alias in aliases.items()}
    if args.skip_srd:
        if args.section != 'spells':
            parser.error('--skip-srd поддерживается для заклинаний')
        open_rules = json.loads((CATALOG.parent / f'srd{args.edition}.json').read_text(encoding='utf-8'))
        srd = {spell['id'] for spell in open_rules['spells'] if spell.get('text')}
    saved = set()
    if output.is_file():
        saved = {row['url'] for row in map(json.loads, output.read_text(encoding='utf-8').splitlines())}
    client = SourceClient()
    attempted = collected = 0
    with output.open('a', encoding='utf-8') as review:
        for entry in records(args.edition, args.section)[args.start:]:
            entry_id = spell_ids.get(entry['id'], entry['id'])
            key = f'{args.section}/{entry_id}'
            url = entry.get('url')
            if not url or url in saved:
                continue
            subclass_name = entry.get('ru') if args.section == 'subclasses' else None
            if subclass_name is not None:
                key += '|' + url
            page, anchor = urllib.parse.urldefrag(url)
            if key in existing or entry_id in srd or (anchor and subclass_name is None):
                continue
            if attempted >= args.limit:
                break
            attempted += 1
            try:
                body = source_body(client.get(page), subclass_name, urllib.parse.unquote(anchor))
                if not body or not re.search('[А-Яа-яЁё]', body):
                    print('Карточка не распознана:', key, flush=True)
                    continue
            except urllib.error.HTTPError as error:
                if error.code in {403, 429, 503}:
                    raise
                print(f'HTTP {error.code}: {key}', flush=True)
                continue
            except (ValueError, TimeoutError, urllib.error.URLError) as error:
                print(f'{key}: {error}', flush=True)
                continue
            row = {'key': key, 'name': entry.get('ru') or entry['name'], 'url': url, 'body': body}
            review.write(json.dumps(row, ensure_ascii=False) + '\n')
            review.flush()
            saved.add(url)
            collected += 1
    print(f'Запрошено {attempted}, собрано для сверки {collected}')


if __name__ == '__main__':
    main()
