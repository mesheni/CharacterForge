"""Update structured 2024 spell parameters from their catalog pages."""
import argparse
import html.parser
import importlib.util
import json
from pathlib import Path
import time
import urllib.error


ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / 'src/data'
OUTPUT = DATA / 'spell-metadata2024.json'
spec = importlib.util.spec_from_file_location('reference_sources', ROOT / 'scripts/collect-reference-sources.py')
assert spec and spec.loader
reference_sources = importlib.util.module_from_spec(spec)
spec.loader.exec_module(reference_sources)


class SpellParams(html.parser.HTMLParser):
    fields = {'cast_time': 'casting', 'range': 'range', 'components': 'components', 'duration': 'duration'}

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.depth = 0
        self.active = None
        self.values = {}
        self.parts = []
        self.ignored = 0

    def handle_starttag(self, tag, attrs):
        attributes = dict(attrs)
        if self.active is None and tag == 'li':
            field = next((self.fields[name] for name in attributes.get('class', '').split() if name in self.fields), None)
            if field:
                self.active = field
                self.depth = 1
                self.parts = []
                return
        if self.active is not None:
            if tag in ('sup', 'svg', 'script', 'style'):
                self.ignored += 1
            if tag not in reference_sources.VOID:
                self.depth += 1

    def handle_endtag(self, tag):
        if self.active is None:
            return
        if tag in ('sup', 'svg', 'script', 'style') and self.ignored:
            self.ignored -= 1
        if tag not in reference_sources.VOID:
            self.depth -= 1
        if self.depth == 0:
            text = ' '.join(''.join(self.parts).split())
            _, separator, value = text.partition(':')
            if not separator or not value.strip() or self.active in self.values:
                raise ValueError('Неоднозначный параметр: ' + self.active)
            self.values[self.active] = value.strip()
            self.active = None

    def handle_data(self, data):
        if self.active is not None and not self.ignored:
            self.parts.append(data)


def parse_params(page):
    parser = SpellParams()
    parser.feed(page)
    parser.close()
    if set(parser.values) != set(SpellParams.fields.values()):
        raise ValueError('Отсутствуют обязательные параметры заклинания')
    return parser.values


def save_metadata(metadata):
    temporary = OUTPUT.with_suffix('.tmp')
    temporary.write_text(json.dumps(metadata, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    for attempt in range(20):
        try:
            temporary.replace(OUTPUT)
            return
        except PermissionError:
            if attempt == 19:
                raise
            time.sleep(0.25)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--limit', type=int, default=20)
    parser.add_argument('--include-srd', action='store_true', help='Также загружать параметры заклинаний SRD')
    args = parser.parse_args()
    if args.limit < 1:
        parser.error('--limit должен быть положительным')
    metadata = json.loads(OUTPUT.read_text(encoding='utf-8'))
    records = json.loads((DATA / 'dndsu/spells2024.json').read_text(encoding='utf-8'))
    srd = json.loads((DATA / 'srd2024.json').read_text(encoding='utf-8'))
    aliases = json.loads((DATA / 'dndsu/spell-aliases.json').read_text(encoding='utf-8'))
    canonical = {alias: key for key, alias in aliases.items()}
    srd_ids = {spell['id'] for spell in srd['spells']}
    client = reference_sources.SourceClient()
    attempted = saved = 0
    for entry in records:
        ident = canonical.get(entry['id'], entry['id'])
        existing = metadata.get(ident, {})
        if (ident in srd_ids and not args.include_srd) or all(key in existing for key in SpellParams.fields.values()):
            continue
        if attempted >= args.limit:
            break
        attempted += 1
        try:
            values = parse_params(client.get(entry['url']))
        except urllib.error.HTTPError as error:
            if error.code in {403, 429, 503}:
                raise
            print(f'{ident}: HTTP {error.code}', flush=True)
            continue
        except (ValueError, TimeoutError, urllib.error.URLError) as error:
            print(f'{ident}: {error}', flush=True)
            continue
        metadata[ident] = {**values, **existing}
        save_metadata(metadata)
        saved += 1
        print(f'{ident}: сохранено', flush=True)
    print(f'Обработано {attempted}, сохранено {saved}', flush=True)


if __name__ == '__main__':
    main()
