"""Collect missing 2024 item catalog entries into an external review file."""
import argparse
import importlib.util
import json
from pathlib import Path
import urllib.error

ROOT = Path(__file__).resolve().parent.parent
spec = importlib.util.spec_from_file_location('reference_sources', ROOT/'scripts/collect-reference-sources.py')
assert spec and spec.loader
collector = importlib.util.module_from_spec(spec)
spec.loader.exec_module(collector)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', type=Path)
    parser.add_argument('--source-id', type=int, required=True)
    args = parser.parse_args()
    output = args.output.resolve()
    if output.is_relative_to(ROOT):
        parser.error('Файл для сверки должен находиться вне репозитория')
    existing = json.loads((ROOT/'src/data/dndsu/items2024.json').read_text(encoding='utf-8'))
    known = {entry.get('url') for entry in existing}
    reviewed = set()
    if output.exists():
        reviewed = {row['url'] for row in map(json.loads, output.read_text(encoding='utf-8').splitlines())}
    client = collector.SourceClient()
    index = json.JSONDecoder().raw_decode(client.get('https://next.dnd.su/items/').split('window.LIST = ',1)[1])[0]
    with output.open('a',encoding='utf-8') as stream:
        for card in index['cards']:
            if args.source_id not in card.get('filter_source',[]):
                continue
            url = 'https://next.dnd.su'+card['link']
            if url in known or url in reviewed:
                continue
            try:
                body = collector.source_body(client.get(url))
                if not body:
                    raise ValueError('Не найдено описание предмета')
            except urllib.error.HTTPError as error:
                if error.code in {403,429,503}:
                    raise
                print(f'{url}: HTTP {error.code}',flush=True)
                continue
            except (ValueError,TimeoutError,urllib.error.URLError) as error:
                print(f'{url}: {error}',flush=True)
                continue
            row={'url':url,'name':card['title_en'],'ru':card['title'],'category':card.get('item_icon_title'),
                 'rarity':card.get('item_tags',{}).get('rarity',{}).get('tag_title'),
                 'attunement':'attunement' in card.get('item_tags',{}),'sourceId':args.source_id,'body':body}
            stream.write(json.dumps(row,ensure_ascii=False)+'\n')
            stream.flush()
            print(card['title_en']+': собрано',flush=True)


if __name__ == '__main__':
    main()
