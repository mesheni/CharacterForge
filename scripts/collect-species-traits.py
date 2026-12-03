"""Собрать точные тексты черт видов dnd.su в public/reference-details.

Страница вида содержит общее описание расы, поэтому резать опубликованный
текст вида по заголовкам ненадёжно. Здесь тексты берутся из разметки самих
черт: в 2024 каждая черта — отдельный <p class="article-body__feature">,
в 2014 — абзац с ведущим <span class="article-body__feature-name">,
<span class="dnd-feature-name"> или жирным курсивом
(<strong><em>Название</em></strong> и варианты вложенности/атрибутов).

Результат — species-traits.json с ключами species/<id>/<название черты>.
Скрипт уважает robots.txt через общий клиент collect-reference-sources.py.
"""
import argparse
import html
import importlib.util
import json
import re
import urllib.parse
from pathlib import Path


ROOT = Path(__file__).resolve().parent.parent
CATALOG = ROOT / 'src/data/dndsu'
DETAILS = ROOT / 'public/reference-details'


def load_collector():
    path = ROOT / 'scripts/collect-reference-sources.py'
    spec = importlib.util.spec_from_file_location('collector', path)
    if spec is None or spec.loader is None:
        raise RuntimeError(f'Не удалось загрузить {path}')
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


collector = load_collector()


def clean_text(fragment):
    fragment = re.sub(r'<br\s*/?>', '\n', fragment)
    fragment = re.sub(r'</(?:p|li|div|ul|ol|h[1-6]|blockquote)>', '\n', fragment)
    text = html.unescape(re.sub(r'<[^>]+>', '', fragment)).replace('\xa0', ' ')
    lines = [re.sub(r'[ \t]+', ' ', line).strip() for line in text.split('\n')]
    return '\n'.join(line for line in lines if line).strip()


def normalize(value):
    value = html.unescape(value).lower().replace('ё', 'е')
    value = value.replace('’', '').replace("'", '')
    value = re.sub(r'\s+\d+\s*(?:фут\w*|фт\.?)\s*$', '', value)
    value = re.sub(r'[^\w]+', ' ', value, flags=re.UNICODE)
    return ' '.join(value.split())


def matching_div(html_text, start):
    depth = 0
    for match in re.finditer(r'</?div\b[^>]*>', html_text[start:]):
        depth += -1 if match.group(0).startswith('</') else 1
        if depth == 0:
            return html_text[start:start + match.end()]
    return html_text[start:]


def article_body(html_text):
    match = re.search(r'<div[^>]+itemprop="articleBody"[^>]*>', html_text)
    return matching_div(html_text, match.start()) if match else ''


FEATURE_NAME_2024 = re.compile(r"<span[^>]*class=['\"]article-body__feature-name['\"][^>]*>(.*?)</span>", re.S)
FEATURE_SPAN_2014 = re.compile(r"<span[^>]*class=['\"](?:article-body__feature-name|dnd-feature-name)['\"][^>]*>(.*?)</span>", re.S)
BLOCKS = re.compile(r'<h[1-6][^>]*>.*?</h[1-6]>|<p[^>]*>.*?</p>|<ul[^>]*>.*?</ul>|<ol[^>]*>.*?</ol>|<table[^>]*>.*?</table>|<hr[^>]*>', re.S)
PREFIX = re.compile(r'^<p[^>]*>')
WRAP_TAG = re.compile(r'<(/?)(strong|b|em|i)\b[^>]*>', re.I)
CLOSE_WRAP = re.compile(r'</(?:strong|b|em|i)\s*>', re.I)


def has_class(block, class_name):
    tag = block.split('>', 1)[0]
    return re.search(r"class=['\"][^'\"]*\b" + re.escape(class_name) + r"\b", tag) is not None


def strip_p(block):
    return re.sub(r'</p>\s*$', '', PREFIX.sub('', block))


def leading_wrapped_name(inner):
    """Название черты, обёрнутое в жирный/курсив в любом порядке и с атрибутами:
    <strong><em>Имя</em></strong>, <em><strong>Имя.</strong></em>,
    <strong style="font-style: italic;">Имя.</strong>.
    Название может быть разбито вложенной разметкой: <em>Тёмное </em><em>зрение</em>.
    Возвращает (имя, позиция после закрывающих тегов).
    """
    start = 0
    while start < len(inner) and inner[start].isspace():
        start += 1
    first = WRAP_TAG.match(inner, start)
    if not first or first.group(1):
        return None, 0
    depth = 0
    pos = start
    pieces = []
    while pos < len(inner):
        tag = WRAP_TAG.match(inner, pos)
        if tag:
            depth += -1 if tag.group(1) else 1
            pos = tag.end()
            if depth == 0:
                break
            continue
        if inner[pos] == '<':
            end = inner.find('>', pos)
            if end < 0:
                return None, 0
            pos = end + 1
            continue
        end = inner.find('<', pos)
        if end < 0:
            return None, 0
        pieces.append(inner[pos:end])
        pos = end
    if depth != 0:
        return None, 0
    name = clean_text(''.join(pieces)).strip()
    if not name:
        return None, 0
    while True:
        shift = re.match(r'\s*[.:]?\s*', inner[pos:])
        if shift:
            pos += shift.end()
        closing = CLOSE_WRAP.match(inner, pos)
        if not closing:
            break
        pos = closing.end()
    return re.sub(r'[.:;]+$', '', name).strip(), pos


def features_2024(html_text):
    """Черты вида на странице 2024: список (название, текст).

    Каждая черта — отдельный <p class="article-body__feature">, после разметки
    идёт общее описание вида (article-body__any-left) — его отбрасываем.
    Абзацы и списки между чертами считаем продолжением предыдущей черты.
    """
    body = article_body(html_text)
    entries = []
    for block in BLOCKS.findall(body):
        if block.startswith('<hr') or has_class(block, 'article-body__any-left'):
            break
        if block.startswith('<h'):
            continue
        if block.startswith('<p') and has_class(block, 'article-body__feature'):
            inner = strip_p(block)
            name = FEATURE_NAME_2024.search(inner)
            if not name:
                text = clean_text(inner)
                if entries and text:
                    entries[-1][1].append(text)
                continue
            description = clean_text(inner[name.end():]).lstrip('. ').strip()
            entries.append([clean_text(name.group(1)), [description] if description else []])
            continue
        text = clean_text(block)
        if entries and text:
            entries[-1][1].append(text)
    return [(name, '\n'.join(parts)) for name, parts in entries]


def features_2014(html_text):
    """Черты вида на странице 2014: список (название, текст).

    Встречаются три варианта разметки черты:
      <p class="article-body__feature"><span class="article-body__feature-name">…</span>. …
      <p><span class="dnd-feature-name">…</span>. …
      <p><strong><em>…</em></strong>. …  /  <p><strong><em>…</em>.</strong> …
    Продолжение черты (абзацы, списки) относится к ней, пока не начнётся
    следующая черта или заголовок раздела.
    """
    body = article_body(html_text)
    entries = []
    continuation = False
    for block in BLOCKS.findall(body):
        if block.startswith('<h') or block.startswith('<hr'):
            continuation = False
            continue
        if block.startswith('<p'):
            inner = strip_p(block)
            name, end = None, 0
            span = FEATURE_SPAN_2014.search(inner)
            if span and not inner[:span.start()].strip():
                name, end = clean_text(span.group(1)), span.end()
            elif not has_class(block, 'article-body__feature'):
                # Без класса article-body__feature жирный курсив — тоже черта;
                # внутри него жирный курсив бывает подпунктом черты (варианты устройства).
                name, end = leading_wrapped_name(inner)
            if name:
                name = re.sub(r'[.:;]+$', '', name).strip()
            if name:
                description = clean_text(inner[end:]).lstrip('. ').strip()
                entries.append([name, [description] if description else []])
                continuation = True
                continue
        text = clean_text(block)
        if re.match(r'Источник\s*:', text, re.I):
            # Начало блока другого источника: это не продолжение предыдущей черты.
            continuation = False
            continue
        if continuation and text:
            entries[-1][1].append(text)
    return [(name, '\n'.join(parts)) for name, parts in entries]


def pick(candidates, trait):
    """Выбрать текст черты: при дальности в названии («Тёмное зрение 120 фт.»)
    предпочесть вариант с этим числом, иначе первый по порядку в статье."""
    if not candidates:
        return None
    distance = re.search(r'(\d+)\s*(?:фут|фт)', trait)
    if distance:
        pattern = re.compile(r'\b' + distance.group(1) + r'\s*фут')
        for text in candidates:
            if pattern.search(text[:400]):
                return text
    return candidates[0]


def entries_for(edition):
    if edition == '2024':
        return json.loads((CATALOG / 'origins2024.json').read_text(encoding='utf-8'))['species']
    return json.loads((CATALOG / 'origins2014.json').read_text(encoding='utf-8'))['species']


def collect(edition, client, limit=None, only=None):
    species = entries_for(edition)
    if only:
        species = [entry for entry in species if entry['id'] in only]
    pages = {}
    for entry in species:
        page = urllib.parse.urldefrag(entry['url'])[0]
        pages.setdefault(page, []).append(entry)
    features = {}
    failed = []
    pages = list(pages.items())
    if limit:
        pages = pages[:limit]
    for page, group in pages:
        try:
            html_text = client.get(page)
        except Exception as error:  # noqa: BLE001 — сетевые сбои не должны ронять сбор
            print(f'{edition} {page}: {error}', flush=True)
            failed.extend(entry['id'] for entry in group)
            continue
        found = (features_2024 if edition == '2024' else features_2014)(html_text)
        index = {}
        for name, text in found:
            index.setdefault(normalize(name), []).append(text)
        for entry in group:
            for trait in entry.get('traits') or []:
                text = pick(index.get(normalize(trait)) or [], trait)
                if text:
                    features[f"species/{entry['id']}/{trait}"] = text
                else:
                    print(f"Не найдена черта: {edition} {entry['id']} — {trait}", flush=True)
        print(f'{edition} {page}: черт {len(found)}, видов {len(group)}', flush=True)
    print(f'{edition}: страниц {len(pages)}, текстов {len(features)}, сбоев {len(failed)}', flush=True)
    return features, failed


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--edition', choices=['2014', '2024'])
    parser.add_argument('--limit', type=int, default=0, help='максимум страниц для проверки')
    parser.add_argument('--only', default='', help='через запятую: id видов для проверки')
    parser.add_argument('--merge', action='store_true', help='дописать собранные тексты в существующий файл')
    args = parser.parse_args()
    editions = [args.edition] if args.edition else ['2014', '2024']
    only = {name for name in args.only.split(',') if name}
    client = collector.SourceClient()
    for edition in editions:
        features, _ = collect(edition, client, args.limit, only or None)
        if args.limit or (only and not args.merge):
            print(json.dumps(features, ensure_ascii=False, indent=2)[:3000])
            continue
        path = DETAILS / edition / 'species-traits.json'
        merged = features
        if args.merge and path.exists():
            merged = {**json.loads(path.read_text(encoding='utf-8')), **features}
        path.write_text(json.dumps(merged, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
        print(f'{edition}: записано {len(merged)} текстов в {path}', flush=True)


if __name__ == '__main__':
    main()
