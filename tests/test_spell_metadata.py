import importlib.util
from pathlib import Path
import unittest
from unittest.mock import Mock, patch

ROOT = Path(__file__).resolve().parent.parent
spec = importlib.util.spec_from_file_location('spell_metadata', ROOT / 'scripts/collect-spell-metadata.py')
assert spec and spec.loader
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


class SpellMetadataTests(unittest.TestCase):
    def test_extracts_nested_values_and_ignores_footnote(self):
        html = '''<ul>
          <li class="cast_time"><strong>Время:</strong> <a>Реакция</a>, когда цель атакует</li>
          <li class="range"><strong>Дистанция:</strong> На себя<sup>?</sup></li>
          <li class="components"><strong>Компоненты:</strong> В, С, М (жемчужина)</li>
          <li class="duration"><strong>Длительность:</strong> Концентрация, до 1 минуты</li>
        </ul>'''
        self.assertEqual(module.parse_params(html), {
            'casting': 'Реакция, когда цель атакует', 'range': 'На себя',
            'components': 'В, С, М (жемчужина)', 'duration': 'Концентрация, до 1 минуты',
        })

    def test_rejects_incomplete_and_duplicate_fields(self):
        with self.assertRaises(ValueError):
            module.parse_params('<li class="range">Дистанция: 60 футов</li>')
        with self.assertRaises(ValueError):
            module.parse_params('<li class="range">Дистанция: 60 футов</li><li class="range">Дистанция: 30 футов</li>')

    def test_retries_a_temporarily_locked_destination(self):
        temporary = Mock()
        temporary.replace.side_effect = [PermissionError(), None]
        output = Mock()
        output.with_suffix.return_value = temporary
        with patch.object(module, 'OUTPUT', output), patch.object(module.time, 'sleep') as sleep:
            module.save_metadata({'spell': {'range': '30 футов'}})
        self.assertEqual(temporary.replace.call_count, 2)
        sleep.assert_called_once_with(0.25)


if __name__ == '__main__':
    unittest.main()
