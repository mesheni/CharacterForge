"""Publish exact dnd.su descriptions into public/reference-details.

The review/progress file and the fetched cache stay outside the repository. The
published cards are rebuilt from that progress file, so an interrupted run can
continue where it stopped. Requests follow robots.txt and are limited to one
every 1.5 seconds.
"""
import argparse
import html
import importlib.util
import json
import re
import sys
import time
import urllib.error
import urllib.parse
from pathlib import Path


ROOT = Path(__file__).resolve().parent.parent
CATALOG = ROOT / 'src/data/dndsu'
DETAILS = ROOT / 'public/reference-details'
SECTIONS = ['species', 'backgrounds', 'feats', 'spells', 'items', 'classes', 'subclasses']
ALIASES = {
    'barbarian': ['berserker', 'path of the berserker'],
    'bard': ['lore', 'college of lore'],
    'cleric': ['life', 'life domain'],
    'druid': ['land', 'circle of the land'],
    'fighter': ['champion'],
    'monk': ['open hand', 'way of the open hand', 'warrior of the open hand'],
    'paladin': ['devotion', 'oath of devotion'],
    'ranger': ['hunter'],
    'rogue': ['thief'],
    'sorcerer': ['draconic bloodline', 'draconic sorcery'],
    'warlock': ['fiend', 'the fiend', 'fiend patron'],
    'wizard': ['evocation', 'school of evocation', 'evoker'],
}


def load_collector():
    spec = importlib.util.spec_from_file_location('collector', ROOT / 'scripts/collect-reference-sources.py')
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


collector = load_collector()


def records(edition, section):
    return collector.records(edition, section)


def normalize(value):
    value = html.unescape(value).lower().replace('ё', 'е')
    value = value.replace('’', '').replace("'", '')
    value = re.sub(r'[^\w]+', ' ', value, flags=re.UNICODE)
    return ' '.join(value.split())


def fragment_text(fragment):
    """Render an HTML fragment as the same plain text the site cards use."""
    parser = collector.ArticleParser()
    parser.feed('<div itemprop="description">' + fragment + '</div>')
    # Slices cut before the next heading can leave containers open; close them
    # so the parser flushes the captured text.
    parser.feed('</div>' * 64)
    parser.close()
    blocks = parser.blocks.get('description', [])
    return max(blocks, key=len) if blocks else ''


def clean(text):
    text = re.sub(r'[ \t]+', ' ', text.replace('\r', ''))
    text = re.sub(r'\n[ ]+', '\n', text)
    text = re.sub(r'\n{3,}', '\n\n', text)
    return text.strip()


def has_russian(text):
    return bool(text and re.search('[А-Яа-яЁё]', text))


def normalize_2024_headings(text):
    text = re.sub(r'(?m)^Уровень (\d+): (.+)$', lambda match: match[1] + '-й уровень — ' + match[2].strip(), text)
    text = re.sub(r'(?m)^Уровень (\d+) — (.+)$', lambda match: match[1] + '-й уровень — ' + match[2].strip(), text)
    text = re.sub(r'\n{3,}', '\n\n', text)
    text = re.sub(r'(?<=\n)(?<!\n\n)(\d+-й уровень — )', r'\n\n\1', text)
    return clean(text)


def normalize_2014_headings(text):
    lines = text.split('\n')
    output = []
    index = 0
    level_line = re.compile(r'^(\d+)(?:-й)? уровень, (?:опциональное )?умение [^\n]*$')
    # Строки требований в списках умений («Требование: 10 уровень Воина»)
    # тоже задают уровень, но сам текст требования остаётся в описании.
    requirement_line = re.compile(r'^Требование:\s*(\d+)(?:-й)? уровень\b')
    while index < len(lines):
        line = lines[index].strip()
        match = requirement_line.match(line)
        if match:
            previous = len(output) - 1
            while previous >= 0 and not output[previous].strip():
                previous -= 1
            if previous >= 0:
                title = output[previous].strip()
                if not re.match(r'^\d+-й уровень — ', title):
                    output[previous] = match[1] + '-й уровень — ' + title
                output.append(lines[index])
                index += 1
                continue
        match = level_line.match(line)
        if match:
            previous = len(output) - 1
            while previous >= 0 and not output[previous].strip():
                previous -= 1
            if previous >= 0:
                title = output[previous].strip()
                if not re.match(r'^\d+-й уровень — ', title):
                    output[previous] = match[1] + '-й уровень — ' + title
                index += 1
                continue
        output.append(lines[index])
        index += 1
    text = '\n'.join(output)
    text = re.sub(r'(?<=\n)(?<!\n\n)(\d+-й уровень — )', r'\n\n\1', text)
    text = re.sub(r'\n{3,}', '\n\n', text)
    return clean(text)


def normalize_subclass(text, edition):
    return normalize_2024_headings(text) if edition == '2024' else normalize_2014_headings(text)


def between(html_text, start, end_markers):
    """Text of the fragment starting at `start` up to the nearest end marker."""
    tail = html_text[start:]
    positions = [tail.find(marker) for marker in end_markers if tail.find(marker) > 0]
    body = tail[:min(positions)] if positions else tail
    return fragment_text(body)


def matching_div(html_text, start):
    """Slice of a <div> that starts at `start`, including nested divs."""
    depth = 0
    for match in re.finditer(r'</?div\b[^>]*>', html_text[start:]):
        depth += -1 if match.group(0).startswith('</') else 1
        if depth == 0:
            return html_text[start:start + match.end()]
    return html_text[start:]


def extract_2024_class(html_text):
    parts = []
    subtitle = re.search(r'<span class="class__subtitle">(.*?)</span>', html_text, re.S)
    if subtitle:
        parts.append(clean(fragment_text(subtitle[1])))

    becoming = html_text.find('<div class="class__becoming__table')
    traits = html_text.find('<div class="class__core_traits__table')
    features = re.search(r'<div class="class__feature(?:"|\s)', html_text)
    if becoming >= 0:
        end = traits if traits > becoming else (features.start() if features else len(html_text))
        parts.append(clean(fragment_text(html_text[becoming:end])))
    if traits >= 0:
        end = features.start() if features else html_text.find('<div class="class__subclass__holder"', traits)
        if end < 0:
            end = len(html_text)
        block = html_text[traits:end]
        header = re.search(r'<div class="class__core_traits__header">(.*?)</div>', block, re.S)
        lines = []
        if header:
            lines.append(clean(fragment_text(header[1])))
        for caption, value in re.findall(
                r'<div class="class__core_traits__caption">(.*?)</div>\s*<div class="class__core_traits__text">(.*?)</div>',
                block, re.S):
            lines.append(clean(fragment_text(caption)) + ': ' + clean(fragment_text(value)))
        if lines:
            parts.append('\n'.join(lines))

    starts = [match.start() for match in re.finditer(r'<div class="class__feature(?:"|\s)', html_text)]
    holder = html_text.find('<div class="class__subclass__holder"')
    if holder < 0:
        holder = len(html_text)
    for position, start in enumerate(starts):
        end = starts[position + 1] if position + 1 < len(starts) else holder
        if start >= holder:
            break
        segment = html_text[start:end]
        level = re.search(r'data-level="(\d+)"', segment)
        code = re.search(r'data-code="([^"]+)"', segment)
        title_attr = re.search(r'data-title="([^"]+)"', segment)
        title = title_attr[1].strip() if title_attr else ''
        if re.search(r'подкласс|subclass', title, re.I) and code and 'subclass' in code[1]:
            continue
        heading = re.search(r'<h3[^>]*>(.*?)</h3>', segment, re.S)
        heading_text = clean(fragment_text(heading[1])) if heading else ''
        heading_text = re.sub(r'^Уровень \d+:\s*', '', heading_text)
        title = heading_text or title
        if not title:
            continue
        body_start = heading.end() if heading else 0
        body = clean(fragment_text(segment[body_start:]))
        if not body and not heading_text:
            continue
        value = (level[1] if level else '?') + '-й уровень — ' + title
        if body:
            value += '\n' + body
        parts.append(value)
    return clean('\n\n'.join(part for part in parts if part))


def class_feature_blocks_2014(html_text, cut):
    """Yield (position, level, title, body) for class feature anchors."""
    pattern = re.compile(r"<h3[^>]*>\s*<span id=['\"]feature\.([^'\"]+)['\"]>(.*?)</span>\s*</h3>", re.S)
    blocks = []
    for match in pattern.finditer(html_text):
        if match.start() >= cut:
            continue
        title = clean(fragment_text(match[2]))
        after = match.end()
        level = re.search(r'<p[^>]*>\s*<em[^>]*>\s*(\d+)-й уровень[^<]*(?:<[^>]+>[^<]*)*</em>\s*</p>', html_text[after:after + 600])
        if not level:
            continue
        body_start = after + level.end()
        next_heading = re.search(r'<h[23][^>]*>', html_text[body_start:body_start + 200000])
        body_end = body_start + next_heading.start() if next_heading else len(html_text)
        text = clean(fragment_text(html_text[body_start:body_end]))
        blocks.append((match.start(), level[1], title, text))
    return blocks


def extract_2014_class(html_text, subclass_anchors, subclass_titles):
    cut = len(html_text)
    for anchor in subclass_anchors:
        found = re.search(r"<h2[^>]*>\s*<span id=['\"]" + re.escape(anchor) + r"['\"]>", html_text)
        if found:
            cut = min(cut, found.start())
    for title in subclass_titles:
        found = re.search(r'<h2[^>]*>(?:\s*<span[^>]*>)?\s*' + re.escape(html.escape(title)) + r'\s*(?:</span>)?\s*</h2>', html_text)
        if found:
            cut = min(cut, found.start())

    parts = []
    intro = re.search(r'<div class="spoiler_head_body"[^>]*data-key="class\.[^"]+\.intro"', html_text)
    if intro:
        parts.append(clean(fragment_text(matching_div(html_text, intro.start()))))
    for additional in re.finditer(r'<div class="additionalInfo">', html_text):
        if additional.start() >= cut:
            break
        parts.append(clean(fragment_text(matching_div(html_text, additional.start()))))

    blocks = class_feature_blocks_2014(html_text, cut)
    if not blocks:
        # Homebrew classes sometimes keep the same headings but omit level lines.
        return clean('\n\n'.join(parts))
    for _, level, title, body in blocks:
        value = level + '-й уровень — ' + title
        if body:
            value += '\n' + body
        parts.append(value)
    return clean('\n\n'.join(part for part in parts if part))


def subclass_list_sections(html_text, start, names):
    """Append h2 sections right after a subclass block when they list its features.

    Homebrew pages keep option lists («Пайки», «Зачарованные выстрелы»,
    «Чертежи», «Руны») in a separate section after the subclass description.
    """
    sections = []
    position = start
    while names:
        heading = re.search(r'<h2[^>]*>(.*?)</h2>', html_text[position:], re.S)
        if not heading:
            break
        section_start = position + heading.start()
        content_start = position + heading.end()
        following = re.search(r'<h2[^>]*>', html_text[content_start:])
        section_end = content_start + following.start() if following else len(html_text)
        section = html_text[section_start:section_end]
        titles = [normalize(fragment_text(title)) for title in re.findall(r'<h[34][^>]*>(.*?)</h[34]>', section, re.S)]
        if not titles or not any(title in names for title in titles):
            break
        sections.append(fragment_text(html_text[content_start:section_end]))
        position = section_end
    return sections


def extract_2014_subclass(html_text, entry):
    url = entry['url']
    _, fragment = urllib.parse.urldefrag(url)
    block = None
    heading = None
    if fragment:
        parser = collector.ArticleParser(anchor=urllib.parse.unquote(fragment))
        parser.feed(html_text)
        parser.close()
        blocks = parser.blocks.get('subclass', [])
        if blocks:
            block = max(blocks, key=len)
    if not block:
        for title in (entry.get('ru'), entry.get('name')):
            if not title:
                continue
            heading = re.search(r'<h2[^>]*>(?:\s*<span[^>]*>)?\s*' + re.escape(html.escape(title)) + r'\s*(?:</span>)?\s*</h2>', html_text)
            if heading:
                block = between(html_text, heading.end(), ['<h2'])
                break
    if not block:
        return None
    if heading:
        names = {normalize(feature.get('name', '')) for features in (entry.get('features') or {}).values() for feature in features} - {''}
        sections = subclass_list_sections(html_text, heading.end(), names)
        if sections:
            block = block + '\n\n' + '\n\n'.join(sections)
    return normalize_2014_headings(block)


def subclass_holder_blocks(html_text):
    starts = [match.start() for match in re.finditer(r'<div class="class__subclass__holder"', html_text)]
    for index, start in enumerate(starts):
        end = starts[index + 1] if index + 1 < len(starts) else len(html_text)
        yield html_text[start:end]


def extract_2024_subclass(html_text, entry):
    for block in subclass_holder_blocks(html_text):
        title = re.search(r'data-title="([^"]+)"', block)
        code = re.search(r'data-code="([^"]+)"', block)
        if not title:
            continue
        title = title[1].strip()
        code_tail = code[1].split('.')[-1] if code else ''
        slug = entry['url'].rstrip('/').rsplit('/', 1)[-1]
        candidates = {normalize(entry.get('ru', '')), normalize(entry.get('name', '')), normalize(code_tail), normalize(slug), normalize(entry['id'])}
        candidates.discard('')
        if normalize(title) in candidates or normalize(code_tail) == normalize(entry['id']):
            inner = re.sub(r'^<div class="class__subclass__holder"[^>]*>', '', block)
            return normalize_2024_headings(fragment_text(inner))
    # A page can have an unlabelled holder; fall back to the whole article.
    parser = collector.ArticleParser(subclass_name=entry.get('ru'))
    parser.feed(html_text)
    parser.close()
    blocks = parser.blocks.get('subclass', [])
    return normalize_2024_headings(max(blocks, key=len)) if blocks else None


def inventory_rows(html_text):
    rows = []
    for table in re.findall(r'<table.*?</table>', html_text, re.S):
        for row in re.findall(r'<tr[^>]*>(.*?)</tr>', table, re.S):
            cells = re.findall(r'<t[dh][^>]*>(.*?)</t[dh]>', row, re.S)
            if len(cells) < 2:
                continue
            values = [clean(fragment_text(cell)) for cell in cells]
            if not values[0] or values[0].lower() in {'название', 'оружие', 'доспех', 'предмет'}:
                continue
            rows.append(values)
    return rows


def inventory_lookup(html_text):
    """Сопоставить названия предметов с ячейками цены и веса.

    Таблицы снаряжения свёрстаны в две колонки, поэтому в одной строке
    может быть два предмета: имя ищется в любой ячейке, а значениями
    считаются следующие за ней числовые ячейки.
    """
    cells = []
    for row in inventory_rows(html_text):
        cells.extend(row)
    units = re.compile(r'^[\d,./½¼¾—–+\-−]|^(зм|см|мм|фнт\.?|фунт\w*)$', re.I)
    lookup = {}
    for index, value in enumerate(cells):
        if not value or units.match(value):
            continue
        following = []
        for next_value in cells[index + 1:index + 4]:
            if units.match(next_value):
                following.append(next_value)
            else:
                break
        if following:
            plain = re.sub(r'\s*\([^)]*\)\s*$', '', value)
            lookup.setdefault(normalize(value), ' · '.join(following))
            lookup.setdefault(normalize(plain), ' · '.join(following))
    return lookup


def key_for(edition, section, entry, spell_ids):
    entry_id = spell_ids.get(entry['id'], entry['id']) if section == 'spells' else entry['id']
    key = section + '/' + entry_id
    if section == 'subclasses':
        key += '|' + entry['url']
    return key, entry_id


def load_progress(path):
    rows = {}
    if path.is_file():
        for line in path.read_text(encoding='utf-8').splitlines():
            if not line.strip():
                continue
            try:
                row = json.loads(line)
            except json.JSONDecodeError:
                continue
            if row.get('body'):
                rows[row['key']] = row
    return rows


def seed_from_temp(edition, section, rows):
    import glob
    seeded = 0
    hosts = {'dnd.su', '5e14.dnd.su'} if edition == '2014' else {'next.dnd.su'}
    for path in glob.glob(str(Path.home() / 'AppData/Local/Temp/CharacterForge*.jsonl')):
        if '-publish-' in Path(path).name:
            # Собственные файлы прогресса: они могут содержать данные другой редакции.
            continue
        try:
            lines = Path(path).read_text(encoding='utf-8').splitlines()
        except OSError:
            continue
        for line in lines:
            if not line.strip():
                continue
            try:
                row = json.loads(line)
            except json.JSONDecodeError:
                continue
            key = row.get('key') or ''
            if not key.startswith(section + '/') or not row.get('body'):
                continue
            if urllib.parse.urlsplit(row.get('url') or '').hostname not in hosts:
                continue
            if section == 'classes':
                # Раньше страницы классов снимались через articleBody и содержали навигацию.
                continue
            rows.setdefault(key, {'key': key, 'url': row.get('url', ''), 'body': row['body']})
            seeded += 1
    return seeded


def jobs_for(edition, section, spell_ids):
    """Group entries by page URL: (page, fragment, [(key, entry)])."""
    grouped = {}
    for entry in records(edition, section):
        url = entry.get('url')
        if not url:
            continue
        key, _ = key_for(edition, section, entry, spell_ids)
        page, fragment = urllib.parse.urldefrag(url)
        grouped.setdefault(page, []).append((key, entry))
    return [(page, '', items) for page, items in grouped.items()]


def scrape(edition, section, rows, client, limit, checkpoint=None):
    spell_ids = {}
    if section == 'spells':
        aliases = json.loads((CATALOG / 'spell-aliases.json').read_text(encoding='utf-8'))
        spell_ids = {alias: canonical for canonical, alias in aliases.items()}
    jobs = jobs_for(edition, section, spell_ids)
    pending = [job for job in jobs if any(key not in rows for key, _ in job[2])]
    print(f'{edition}/{section}: страниц {len(jobs)}, осталось {len(pending)}', flush=True)
    if limit:
        pending = pending[:limit]
    fetched = 0
    for page, fragment, items in pending:
        missing = [(key, entry) for key, entry in items if key not in rows]
        if not missing:
            continue
        fetched += 1
        try:
            html_text = client.get(page)
        except urllib.error.HTTPError as error:
            if error.code in {403, 429, 503}:
                raise
            print(f'HTTP {error.code}: {page}', flush=True)
            continue
        except (ValueError, TimeoutError, urllib.error.URLError) as error:
            print(f'{page}: {error}', flush=True)
            continue

        if section == 'classes':
            if edition == '2024':
                body = extract_2024_class(html_text)
            else:
                anchors, titles = [], []
                for _, entry in items:
                    _, anchor = urllib.parse.urldefrag(entry['url'])
                    if anchor:
                        anchors.append(urllib.parse.unquote(anchor))
                for candidate in records(edition, 'subclasses'):
                    if candidate.get('classId') == items[0][1]['id']:
                        _, anchor = urllib.parse.urldefrag(candidate['url'])
                        if anchor:
                            anchors.append(urllib.parse.unquote(anchor))
                        if candidate.get('ru'):
                            titles.append(candidate['ru'])
                body = extract_2014_class(html_text, anchors, titles)
            for key, entry in missing:
                if has_russian(body):
                    rows[key] = {'key': key, 'url': entry['url'], 'body': body}
        elif section == 'subclasses':
            if edition == '2024':
                bodies = {key: extract_2024_subclass(html_text, entry) for key, entry in missing}
            else:
                bodies = {key: extract_2014_subclass(html_text, entry) for key, entry in missing}
            for key, entry in missing:
                body = bodies.get(key)
                if has_russian(body):
                    rows[key] = {'key': key, 'url': entry['url'], 'body': body}
                else:
                    print('Не распознан подкласс:', key, flush=True)
        elif section == 'items' and edition == '2014' and '/articles/inventory/147-' in page:
            lookup = inventory_lookup(html_text)
            for key, entry in missing:
                name = entry.get('ru') or entry['name']
                body = lookup.get(normalize(name)) or lookup.get(normalize(re.sub(r'\s*\([^)]*\)\s*$', '', name)))
                if not body:
                    print('Не найдена строка предмета:', key, flush=True)
                    continue
                rows[key] = {'key': key, 'url': entry['url'], 'body': body}
        else:
            body = collector.source_body(html_text)
            if not has_russian(body) and edition == '2024' and len(items) == 1 and items[0][0].startswith('classes/'):
                body = extract_2024_class(html_text)
            for key, entry in missing:
                if has_russian(body):
                    rows[key] = {'key': key, 'url': entry['url'], 'body': body}
                else:
                    print('Не распознано:', key, flush=True)
        if fetched % 25 == 0:
            print(f'{edition}/{section}: страниц обработано {fetched}', flush=True)
            if checkpoint:
                checkpoint()

    print(f'{edition}/{section}: готово страниц {fetched}', flush=True)


def default_subclass_keys(edition, published, scraped):
    """Add class:default aliases for SRD subclasses using the class aliases."""
    srd = json.loads((ROOT / f'src/data/srd{edition}.json').read_text(encoding='utf-8'))
    defaults = srd.get('subclasses', {})
    entries = records(edition, 'subclasses')
    for class_id, info in defaults.items():
        default_name = info['name'] if isinstance(info, dict) else info
        names = [default_name] + ALIASES.get(class_id, [])
        match = next((entry for entry in entries if entry.get('classId') == class_id and any(
            normalize(name) == normalize(entry.get('name', '')) or normalize(name) == normalize(entry.get('id', ''))
            for name in names)), None)
        if not match:
            continue
        key = 'subclasses/' + match['id'] + '|' + match['url']
        body = scraped.get(key, {}).get('body') if isinstance(scraped.get(key), dict) else scraped.get(key)
        if body:
            published['subclasses/' + class_id + ':default'] = body


def publish(edition, section, rows, keep_features=True):
    path = DETAILS / edition / (section + '.json')
    existing = json.loads(path.read_text(encoding='utf-8'))
    updated = 0
    for key, row in rows.items():
        body = row['body'] if isinstance(row, dict) else row
        if body and section == 'subclasses':
            body = normalize_subclass(body, edition)
        if body:
            existing[key] = body
            updated += 1
    if section == 'subclasses':
        default_subclass_keys(edition, existing, rows)
    path.write_text(json.dumps(existing, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(f'{edition}/{section}: опубликовано {updated} описаний, всего {len(existing)}', flush=True)
    return existing


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--edition', choices=['2014', '2024'])
    parser.add_argument('--sections', default=','.join(SECTIONS))
    parser.add_argument('--limit', type=int, default=0, help='максимум страниц на раздел для проверки')
    parser.add_argument('--no-publish', action='store_true')
    args = parser.parse_args()
    editions = [args.edition] if args.edition else ['2014', '2024']
    sections = [name for name in args.sections.split(',') if name]
    for section in sections:
        if section not in SECTIONS:
            parser.error('Неизвестный раздел: ' + section)
    client = collector.SourceClient()
    progress_root = Path.home() / 'AppData/Local/Temp'
    for edition in editions:
        for section in sections:
            progress = progress_root / f'CharacterForge-publish-{edition}-{section}.jsonl'
            rows = load_progress(progress)
            seeded = seed_from_temp(edition, section, rows) if not progress.is_file() else 0
            if seeded:
                with progress.open('a', encoding='utf-8') as handle:
                    for key, row in rows.items():
                        handle.write(json.dumps(row, ensure_ascii=False) + '\n')
            def save_progress(rows=rows, progress=progress):
                with progress.open('w', encoding='utf-8') as handle:
                    for row in rows.values():
                        handle.write(json.dumps(row, ensure_ascii=False) + '\n')
            scrape(edition, section, rows, client, args.limit, save_progress)
            save_progress()
            if not args.no_publish:
                publish(edition, section, rows)


if __name__ == '__main__':
    main()
