"""Compare 2024 reference catalog links with the current dnd.su indexes."""
import argparse
import html.parser
import importlib.util
import json
from pathlib import Path
import re

ROOT=Path(__file__).resolve().parent.parent
DATA=ROOT/'src/data/dndsu'
HOST='https://next.dnd.su'
SECTIONS=('spells','items','species','backgrounds','feats')
spec=importlib.util.spec_from_file_location('reference_sources',ROOT/'scripts/collect-reference-sources.py')
assert spec and spec.loader
collector=importlib.util.module_from_spec(spec)
spec.loader.exec_module(collector)


class LinkParser(html.parser.HTMLParser):
    def __init__(self,section):
        super().__init__(convert_charrefs=True)
        self.section=section
        self.links=set()

    def handle_starttag(self,tag,attrs):
        href=dict(attrs).get('href','')
        if tag=='a' and re.fullmatch(r'/'+self.section+r'/[a-z0-9-]+/?',href):
            self.links.add(HOST+href.rstrip('/'))


def page_links(section,page):
    if 'window.LIST = ' in page:
        index=json.JSONDecoder().raw_decode(page.split('window.LIST = ',1)[1])[0]
        return {HOST+card['link'].rstrip('/') for card in index['cards'] if re.fullmatch(r'/'+section+r'/[a-z0-9-]+/?',card.get('link',''))}
    parser=LinkParser(section)
    parser.feed(page)
    parser.close()
    return parser.links


def identity(section,url):
    path=url.rstrip('/')
    match=re.search(r'/'+section+r'/(\d+)-[^/]+$',path)
    return match.group(1) if match else path


def compare(section,source,local):
    source={url.rstrip('/') for url in source}
    local={url.rstrip('/') for url in local}
    by_id={identity(section,url):url for url in local}
    missing=[]
    changed=[]
    for url in sorted(source-local):
        previous=by_id.get(identity(section,url))
        if previous:
            changed.append((previous,url))
        else:
            missing.append(url)
    return missing,changed


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--section',choices=SECTIONS,action='append')
    args=parser.parse_args()
    origins=json.loads((DATA/'origins2024.json').read_text(encoding='utf-8'))
    client=collector.SourceClient()
    total_missing=total_changed=0
    for section in args.section or SECTIONS:
        records=origins[section] if section in origins else json.loads((DATA/(section+'2024.json')).read_text(encoding='utf-8'))
        local={entry['url'] for entry in records if entry.get('url')}
        source=page_links(section,client.get(HOST+'/'+section+'/'))
        if not source:
            raise ValueError('Не удалось распознать индекс: '+section)
        missing,changed=compare(section,source,local)
        print(f'{section}: источник {len(source)}, отсутствует {len(missing)}, изменён адрес {len(changed)}',flush=True)
        for url in missing:
            print('  отсутствует: '+url,flush=True)
        for old,new in changed:
            print('  адрес: '+old+' → '+new,flush=True)
        total_missing+=len(missing)
        total_changed+=len(changed)
    if total_missing or total_changed:
        raise SystemExit(1)


if __name__=='__main__':
    main()
