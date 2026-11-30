import importlib.util
from pathlib import Path
import unittest

root = Path(__file__).resolve().parent.parent
spec = importlib.util.spec_from_file_location('item_metadata', root/'scripts/collect-item-metadata.py')
assert spec and spec.loader
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


class ItemMetadataTests(unittest.TestCase):
    def test_attunement_requirement_and_nested_markup(self):
        page = '<ul class="params-items"><li class="size-type-alignment">Оружие (<span>меч</span>), легендарное (требуется настройка <a>Паладином</a>)</li></ul>'
        self.assertEqual(module.attunement_condition(page), 'Паладином')

    def test_unrestricted_attunement(self):
        self.assertEqual(module.attunement_condition('<li class="size-type-alignment">Кольцо (требуется настройка)</li>'), '')

    def test_attunement_in_variant_list(self):
        self.assertEqual(module.attunement_condition('<li class="size-type-alignment">Жезл, редкость варьируется (+1 Необычный, +2 Редкий, требуется настройка Колдуном)</li>'), 'Колдуном')
        self.assertEqual(module.attunement_condition('<li class="size-type-alignment">Предмет (Необычный (Серебряный) или Редкий (Золотой), требуется настройка)</li>'), '')

    def test_rejects_missing_or_ambiguous_header(self):
        for page in ('<p>требуется настройка Паладином</p>', '<li class="size-type-alignment">Оружие, редкое</li>', '<li class="size-type-alignment">(требуется настройка)</li><li class="size-type-alignment">(требуется настройка)</li>'):
            with self.subTest(page=page), self.assertRaises(ValueError):
                module.attunement_condition(page)


if __name__ == '__main__':
    unittest.main()
