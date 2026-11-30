import importlib.util
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

root=Path(__file__).resolve().parent.parent
spec=importlib.util.spec_from_file_location('catalog_publish',root/'scripts/publish-catalog-items2024.py')
assert spec and spec.loader
module=importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


class CatalogPublishTests(unittest.TestCase):
    def test_publishes_reviewed_item_and_attunement(self):
        with tempfile.TemporaryDirectory() as folder:
            path=Path(folder)
            catalog,descriptions,attunement=(path/name for name in ('catalog.json','descriptions.json','attunement.json'))
            review,summaries=path/'review.jsonl',path/'summaries.json'
            catalog.write_text('[]',encoding='utf-8')
            descriptions.write_text('{}',encoding='utf-8')
            attunement.write_text('{}',encoding='utf-8')
            row={'url':'https://next.dnd.su/items/123-example','sourceId':318,'name':'Example','ru':'Пример',
                 'category':'Оружие','rarity':'редкое','attunement':True,'body':'Оружие (требуется настройка Паладином)'}
            review.write_text(json.dumps(row,ensure_ascii=False)+'\n',encoding='utf-8')
            summaries.write_text(json.dumps({'example':'Проверенный эффект'},ensure_ascii=False),encoding='utf-8')
            with patch.object(module,'CATALOG',catalog),patch.object(module,'DESCRIPTIONS',descriptions),patch.object(module,'ATTUNEMENT',attunement),patch('sys.argv',['publish',str(review),str(summaries)]):
                module.main()
            self.assertEqual(json.loads(catalog.read_text(encoding='utf-8'))[0]['source'],'World of Warcraft')
            self.assertEqual(json.loads(descriptions.read_text(encoding='utf-8'))['items/example'],'Проверенный эффект')
            self.assertEqual(json.loads(attunement.read_text(encoding='utf-8'))['example'],'Паладином')

    def test_preserves_existing_description_on_identifier_collision(self):
        with tempfile.TemporaryDirectory() as folder:
            path=Path(folder)
            catalog=path/'catalog.json'
            descriptions=path/'descriptions.json'
            attunement=path/'attunement.json'
            review=path/'review.jsonl'
            summaries=path/'summaries.json'
            catalog.write_text('[]',encoding='utf-8')
            descriptions.write_text(json.dumps({'items/example':'Существующий текст'},ensure_ascii=False),encoding='utf-8')
            attunement.write_text('{}',encoding='utf-8')
            review.write_text(json.dumps({'url':'https://next.dnd.su/items/123-example','sourceId':318})+'\n',encoding='utf-8')
            summaries.write_text(json.dumps({'example':'Новый текст'},ensure_ascii=False),encoding='utf-8')
            with patch.object(module,'CATALOG',catalog),patch.object(module,'DESCRIPTIONS',descriptions),patch.object(module,'ATTUNEMENT',attunement),patch('sys.argv',['publish',str(review),str(summaries)]):
                with self.assertRaises(ValueError):
                    module.main()
            self.assertEqual(json.loads(descriptions.read_text(encoding='utf-8'))['items/example'],'Существующий текст')
            self.assertEqual(json.loads(catalog.read_text(encoding='utf-8')),[])


if __name__=='__main__':
    unittest.main()
