"""Publish reviewed 2024 item records and original summaries from a review file."""
import argparse
import json
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT/'src/data'
CATALOG = DATA/'dndsu/items2024.json'
DESCRIPTIONS = ROOT/'public/reference-details/2024/items.json'
ATTUNEMENT = DATA/'item-attunement2024.json'
SOURCES = {318:('World of Warcraft','Sourcebooks')}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('review',type=Path)
    parser.add_argument('descriptions',type=Path)
    args = parser.parse_args()
    review = args.review.resolve()
    if review.is_relative_to(ROOT):
        parser.error('Файл источников для сверки должен быть вне репозитория')
    rows = [json.loads(line) for line in review.read_text(encoding='utf-8').splitlines() if line.strip()]
    summaries = json.loads(args.descriptions.read_text(encoding='utf-8'))
    catalog = json.loads(CATALOG.read_text(encoding='utf-8'))
    descriptions = json.loads(DESCRIPTIONS.read_text(encoding='utf-8'))
    attunement = json.loads(ATTUNEMENT.read_text(encoding='utf-8'))
    known_ids = {item['id'] for item in catalog}
    known_urls = {item.get('url') for item in catalog}
    added = []
    for row in rows:
        match = re.fullmatch(r'https://next\.dnd\.su/items/(\d+)-([a-z0-9-]+)',row['url'])
        if not match or row['sourceId'] not in SOURCES:
            raise ValueError('Неизвестный источник или адрес: '+row['url'])
        page_id, ident = match.groups()
        if row['url'] in known_urls:
            raise ValueError('Повтор ссылки: '+row['url'])
        if ident in known_ids or 'items/'+ident in descriptions or ident in attunement:
            alt = f'{ident}-{page_id}'
            if alt in known_ids or 'items/'+alt in descriptions:
                raise ValueError('Повтор или отсутствие проверенного описания: '+ident)
            ident = alt
        if ident not in summaries or not summaries[ident].strip():
            raise ValueError('Повтор или отсутствие проверенного описания: '+ident)
        source, group = SOURCES[row['sourceId']]
        item = {'id':ident,'name':row['name'],'ru':row['ru'],'url':row['url'],'kind':'magic',
                'category':row['category'],'source':source,'sourceId':row['sourceId'],
                'sourceGroup':group,'rarity':row['rarity'],'attunement':row['attunement']}
        if row['attunement']:
            header = row['body'].splitlines()[0]
            condition = re.search(r'\(требуется настройка(?:\s+([^()]+))?\)\s*$',header,re.I)
            if not condition:
                raise ValueError('Не удалось проверить условие настройки: '+ident)
            attunement[ident] = (condition.group(1) or '').strip()
        catalog.append(item)
        descriptions['items/'+ident] = summaries[ident]
        known_ids.add(ident)
        known_urls.add(row['url'])
        added.append(ident)
    if set(added)!=set(summaries):
        raise ValueError('Список описаний не соответствует файлу сверки')
    for path,value,indent in ((CATALOG,catalog,None),(DESCRIPTIONS,descriptions,2),(ATTUNEMENT,attunement,2)):
        temporary=path.with_suffix('.tmp')
        temporary.write_text(json.dumps(value,ensure_ascii=False,indent=indent,separators=(',',':') if indent is None else None)+'\n',encoding='utf-8')
        temporary.replace(path)
    print(f'Добавлено проверенных предметов: {len(added)}')


if __name__ == '__main__':
    main()
