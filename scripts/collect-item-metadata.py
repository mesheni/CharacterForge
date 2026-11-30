"""Collect 2024 magic-item attunement requirements, resuming safely after interruption."""
import argparse
import html.parser
import importlib.util
import json
from pathlib import Path
import re
import urllib.error

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / 'src/data'
OUTPUT = DATA / 'item-attunement2024.json'


def load_script(name, path):
    spec = importlib.util.spec_from_file_location(name, ROOT / path)
    assert spec and spec.loader
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


collector = load_script('reference_sources', 'scripts/collect-reference-sources.py')
saver = load_script('save_metadata', 'scripts/collect-spell-metadata.py')
saver.OUTPUT = OUTPUT


class ItemHeader(html.parser.HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.depth = 0
        self.parts = []
        self.headers = []

    def handle_starttag(self, tag, attrs):
        if not self.depth and tag == 'li' and 'size-type-alignment' in dict(attrs).get('class', '').split():
            self.depth = 1
            self.parts = []
        elif self.depth and tag not in collector.VOID:
            self.depth += 1

    def handle_endtag(self, tag):
        if self.depth and tag not in collector.VOID:
            self.depth -= 1
            if not self.depth:
                self.headers.append(' '.join(''.join(self.parts).split()))

    def handle_data(self, data):
        if self.depth:
            self.parts.append(data)


def attunement_condition(page):
    parser = ItemHeader()
    parser.feed(page)
    parser.close()
    if len(parser.headers) != 1:
        raise ValueError('Неоднозначный заголовок предмета')
    match = re.search(r'(?:\(|,\s*)требуется настройка(?:\s+([^()]+))?\)\s*$', parser.headers[0], re.I)
    if not match:
        raise ValueError('Не найдены условия настройки')
    return (match.group(1) or '').strip()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--limit', type=int, default=20)
    args = parser.parse_args()
    if args.limit < 1:
        parser.error('--limit должен быть положительным')
    records = json.loads((DATA/'dndsu/items2024.json').read_text(encoding='utf-8'))
    metadata = json.loads(OUTPUT.read_text(encoding='utf-8')) if OUTPUT.exists() else {}
    client = collector.SourceClient()
    attempted = saved = 0
    for item in records:
        if not item.get('attunement') or item['id'] in metadata:
            continue
        if attempted >= args.limit:
            break
        attempted += 1
        try:
            condition = attunement_condition(client.get(item['url']))
        except urllib.error.HTTPError as error:
            if error.code in {403, 429, 503}:
                raise
            print(f'{item["id"]}: HTTP {error.code}', flush=True)
            continue
        except (ValueError, TimeoutError, urllib.error.URLError) as error:
            print(f'{item["id"]}: {error}', flush=True)
            continue
        metadata[item['id']] = condition
        saver.save_metadata(metadata)
        saved += 1
        print(item['id']+': сохранено', flush=True)
    print(f'Обработано {attempted}, сохранено {saved}')


if __name__ == '__main__':
    main()
