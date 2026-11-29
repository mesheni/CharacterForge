import importlib.util
from pathlib import Path
import unittest

root = Path(__file__).resolve().parent.parent
spec = importlib.util.spec_from_file_location('beast_stats', root/'scripts/collect-beast-stats.py')
assert spec and spec.loader
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


class BeastStatsTests(unittest.TestCase):
    def test_extracts_stats_and_ignores_tooltip_markers(self):
        page = '''<ul class="params-bestiary">
          <li>Средний<sup>?</sup> Зверь, без мировоззрения</li>
          <li><strong>Класс Защиты</strong> 12 <strong>Инициатива</strong> +2</li>
          <li><strong>Скорость</strong> 40 футов</li>
          <li><div>СИЛ</div><div>14</div><div>ЛОВ</div><div>15</div><div>ТЕЛ</div><div>12</div>
          <div>ИНТ</div><div>3</div><div>МДР</div><div>12</div><div>ХАР</div><div>6</div></li>
          <li><strong>Навыки</strong> Скрытность <strong>+4</strong></li>
          <li><strong>Чувства</strong> Тёмное зрение 60 футов</li>
          <li class="article-body__monster__section"><h3 class="article-body__monster__section-title">Действия</h3>
          <p class="article-body__monster-attack"><span class="article-body__monster-attack__name">Укус</span>.
          Бросок рукопашной атаки: +4, досягаемость 5 фт. Попадание: 5 (1к6 + 2) Колющего урона.</p>
          <p class="article-body__monster-attack"><span class="article-body__monster-attack__name">Царапина</span>.
          Бросок рукопашной атаки: +2. Попадание: 1 Рубящего урона.</p>
          <p class="article-body__monster-attack"><span class="article-body__monster-attack__name">Жало</span>.
          Бросок рукопашной атаки: +1, досягаемость 10 фт. Попадание: 1 урона Огнём плюс 5 (2к4) урона Ядом.</p>
          <p class="article-body__monster-attack"><span class="article-body__monster-attack__name">Камень</span>.
          Бросок дальнобойной атаки: +5, дистанция 25/50 фт. Попадание: 10 (2к6 + 3) Дробящего урона.</p>
          <p class="article-body__monster-attack"><span class="article-body__monster-attack__name">Условная атака</span>.
          Бросок рукопашной атаки: +2. Попадание: 1 Колющего урона. Если цель отравлена, плюс 5 (2к4) урона Ядом.</p>
          <p class="article-body__monster-save-effect"><span class="article-body__monster-save-effect__name">Рык</span>.
          Спасбросок Мудрости: Сл 11.</p></li>
        </ul>'''
        result = module.parse_stats(page)
        self.assertEqual(result['size'], 'Средний')
        self.assertEqual(result['ac'], 12)
        self.assertEqual(result['speed'], '40 футов')
        self.assertEqual(result['abilities']['ЛОВ'], 15)
        self.assertEqual(result['skills'], 'Скрытность +4')
        self.assertEqual(result['senses'], 'Тёмное зрение 60 футов')
        self.assertEqual(result['entries'], [
            {'section':'Действия','name':'Укус','attackBonus':'+4','reach':'5 футов','damage':'1к6 + 2 колющего'},
            {'section':'Действия','name':'Царапина','attackBonus':'+2','damage':'1 рубящего'},
            {'section':'Действия','name':'Жало','attackBonus':'+1','reach':'10 футов','damage':'1 огнём','extraDamage':['2к4 ядом']},
            {'section':'Действия','name':'Камень','attackBonus':'+5','range':'25/50 футов','damage':'2к6 + 3 дробящего'},
            {'section':'Действия','name':'Условная атака','attackBonus':'+2','damage':'1 колющего'},
            {'section':'Действия','name':'Рык'},
        ])

    def test_rejects_incomplete_block(self):
        with self.assertRaises(ValueError):
            module.parse_stats('<ul class="params-bestiary"><li>Скорость 40 футов</li></ul>')


if __name__ == '__main__':
    unittest.main()
