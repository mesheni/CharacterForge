"""Collect structured 2024 beast statistics for the Wild Shape picker."""
import argparse
import html.parser
import importlib.util
import json
from pathlib import Path
import re
import urllib.error

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / 'src/data'
OUTPUT = DATA / 'beast-stats2024.json'
spec = importlib.util.spec_from_file_location('collector', ROOT / 'scripts/collect-reference-sources.py')
assert spec and spec.loader
collector = importlib.util.module_from_spec(spec)
spec.loader.exec_module(collector)
save_spec = importlib.util.spec_from_file_location('save_metadata', ROOT / 'scripts/collect-spell-metadata.py')
assert save_spec and save_spec.loader
saver = importlib.util.module_from_spec(save_spec)
save_spec.loader.exec_module(saver)
saver.OUTPUT = OUTPUT


class StatParser(html.parser.HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.stack = []
        self.item = None
        self.items = []
        self.suppressed = 0
        self.heading = None
        self.section = ''
        self.paragraph = None
        self.entries = []

    def handle_starttag(self, tag, attrs):
        attributes = dict(attrs)
        classes = attributes.get('class', '').split()
        if tag == 'li' and self.item is None and any('params-bestiary' in item for item in self.stack):
            self.item = (len(self.stack) + 1, [])
        if tag == 'h3' and 'article-body__monster__section-title' in classes:
            self.heading = []
        if tag == 'p' and any('article-body__monster__section' in item for item in self.stack) and any(kind in classes for kind in ('article-body__feature', 'article-body__monster-attack', 'article-body__monster-save-effect')):
            self.paragraph = {'depth':len(self.stack)+1,'name':[],'text':[],'section':self.section,'attack':'article-body__monster-attack' in classes}
        if tag not in collector.VOID:
            self.stack.append(attributes.get('class', '').split())
        if self.item is not None and tag in {'sup', 'svg', 'script', 'style'}:
            self.suppressed += 1

    def handle_endtag(self, tag):
        if self.item is not None and tag in {'sup', 'svg', 'script', 'style'} and self.suppressed:
            self.suppressed -= 1
        if self.item is not None and tag == 'li' and len(self.stack) == self.item[0]:
            self.items.append(' '.join(''.join(self.item[1]).split()))
            self.item = None
        if tag == 'h3' and self.heading is not None:
            self.section = ' '.join(''.join(self.heading).split())
            self.heading = None
        if self.paragraph is not None and tag == 'p' and len(self.stack) == self.paragraph['depth']:
            self.entries.append(self.paragraph)
            self.paragraph = None
        if tag not in collector.VOID and self.stack:
            self.stack.pop()

    def handle_data(self, data):
        if self.item is not None and not self.suppressed:
            self.item[1].append(data)
        if self.heading is not None and not self.suppressed:
            self.heading.append(data)
        if self.paragraph is not None and not self.suppressed:
            self.paragraph['text'].append(data)
            if any('article-body__feature-name' in item or 'article-body__monster-attack__name' in item or 'article-body__monster-save-effect__name' in item for item in self.stack):
                self.paragraph['name'].append(data)


def parse_stats(page):
    parser = StatParser()
    parser.feed(page)
    parser.close()
    size = next((x.split('Зверь')[0].strip(' ,') for x in parser.items if 'Зверь' in x and 'мировоззрен' in x), None)
    armor = next((m.group(1) for x in parser.items if (m := re.search(r'Класс Защиты\s*(\d+)', x))), None)
    speed = next((x.removeprefix('Скорость').strip() for x in parser.items if x.startswith('Скорость')), None)
    abilities = {}
    for item in parser.items:
        for key, value in re.findall(r'(СИЛ|ЛОВ|ТЕЛ|ИНТ|МДР|ХАР)\s*(\d+)', item):
            if key in abilities:
                raise ValueError('Повтор характеристики: ' + key)
            abilities[key] = int(value)
    if not size or not armor or not speed or len(abilities) != 6:
        raise ValueError('Неполные параметры зверя')
    skills = next((x.removeprefix('Навыки').strip() for x in parser.items if x.startswith('Навыки')), '')
    skills = re.sub(r'([а-яё])([+-]\d)', r'\1 \2', skills, flags=re.I)
    senses = next((x.removeprefix('Чувства').strip() for x in parser.items if x.startswith('Чувства')), '')
    entries = []
    for row in parser.entries:
        name = ' '.join(''.join(row['name']).split())
        if not name:
            continue
        item = {'section':row['section'], 'name':name}
        if row['attack']:
            text = ' '.join(''.join(row['text']).split())
            bonus = re.search(r'Бросок\s+[^:]*атаки\s*:\s*([+-]\d+)', text, re.I)
            damage = re.search(r'Попадание\s*:\s*\d+\s*\((\d+к\d+(?:\s*[+-]\s*\d+)?)\)\s*([А-Яа-яёЁ]+)\s+урон(?:а)?', text, re.I)
            if bonus:
                item['attackBonus'] = bonus.group(1)
            reach = re.search(r'досягаемость\s+(\d+)\s*(?:фт\.?|фут(?:ов|а)?)', text, re.I)
            if reach:
                item['reach'] = reach.group(1) + ' футов'
            distance = re.search(r'дистанция\s+(\d+(?:/\d+)?)\s*(?:фт\.?|фут(?:ов|а)?)', text, re.I)
            if distance:
                item['range'] = distance.group(1) + ' футов'
            if damage:
                item['damage'] = damage.group(1) + ' ' + damage.group(2).lower()
            else:
                fixed = re.search(r'Попадание\s*:\s*(\d+)\s+([А-Яа-яёЁ]+)\s+урон(?:а)?', text, re.I)
                if fixed:
                    item['damage'] = fixed.group(1) + ' ' + fixed.group(2).lower()
                else:
                    reverse = re.search(r'Попадание\s*:\s*(\d+)\s+урона\s+([А-Яа-яёЁ]+)', text, re.I)
                    if reverse:
                        item['damage'] = reverse.group(1) + ' ' + reverse.group(2).lower()
            extras = re.findall(r'Попадание\s*:\s*\d+(?:\s*\([^)]*\))?\s+(?:[А-Яа-яёЁ]+\s+урон(?:а)?|урона\s+[А-Яа-яёЁ]+)\s+плюс\s+\d+\s*\((\d+к\d+(?:\s*[+-]\s*\d+)?)\)\s+урона\s+([А-Яа-яёЁ]+)', text, re.I)
            if extras:
                item['extraDamage'] = [amount + ' ' + kind.lower() for amount, kind in extras]
        entries.append(item)
    return {'size': size, 'ac': int(armor), 'speed': speed, 'abilities': abilities,
            'skills':skills, 'senses':senses, 'entries':entries, 'detailsVersion':4}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--limit', type=int, default=20)
    parser.add_argument('--include-actions', action='store_true', help='Дополнить имеющиеся записи навыками, чувствами и названиями действий')
    args = parser.parse_args()
    if args.limit < 1:
        parser.error('--limit должен быть положительным')
    beasts = json.loads((DATA / 'beasts2024.json').read_text(encoding='utf-8'))
    saved = json.loads(OUTPUT.read_text(encoding='utf-8')) if OUTPUT.exists() else {}
    client = collector.SourceClient()
    page = client.get('https://next.dnd.su/bestiary/')
    index, _ = json.JSONDecoder().raw_decode(page.split('window.LIST = ', 1)[1])
    attempted = collected = 0
    for beast in beasts:
        if beast['id'] in saved and (not args.include_actions or saved[beast['id']].get('detailsVersion') == 4):
            continue
        candidates = [row for row in index['cards'] if row.get('title_en', '').casefold() == beast['name'].casefold()]
        if beast['id'] == 'giant-fly' and not candidates:
            candidates = [{'link':'/bestiary/25970-giant-fly','challenge':'0'}]
        if len(candidates) != 1:
            print(beast['id']+': неоднозначная или отсутствующая карточка', flush=True)
            continue
        row = candidates[0]
        try:
            difficulty = row['challenge']
            parts = difficulty.split('/')
            cr = float(parts[0]) / float(parts[1]) if len(parts) == 2 else float(parts[0])
            if cr != beast['cr']:
                raise ValueError('Несовпадение показателя опасности')
            url = 'https://next.dnd.su' + row['link']
            if attempted >= args.limit:
                break
            attempted += 1
            stats = parse_stats(client.get(url))
        except urllib.error.HTTPError as error:
            if error.code in {403,429,503}:
                raise
            print(f'{beast["id"]}: HTTP {error.code}', flush=True)
            continue
        except (KeyError, ValueError, TimeoutError, urllib.error.URLError) as error:
            print(f'{beast["id"]}: {error}', flush=True)
            continue
        saved[beast['id']] = {'url':url, **stats}
        saver.save_metadata(saved)
        collected += 1
        print(beast['id']+': сохранено', flush=True)
    print(f'Обработано {attempted}, сохранено {collected}')


if __name__ == '__main__':
    main()
