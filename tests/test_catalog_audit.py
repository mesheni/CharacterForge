import importlib.util
from pathlib import Path
import unittest

root=Path(__file__).resolve().parent.parent
spec=importlib.util.spec_from_file_location('catalog_audit',root/'scripts/audit-catalog2024.py')
assert spec and spec.loader
module=importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


class CatalogAuditTests(unittest.TestCase):
    def test_distinguishes_missing_entry_from_changed_slug(self):
        source={'https://next.dnd.su/backgrounds/913-harper','https://next.dnd.su/backgrounds/914-new'}
        local={'https://next.dnd.su/backgrounds/913-arfist/'}
        missing,changed=module.compare('backgrounds',source,local)
        self.assertEqual(missing,['https://next.dnd.su/backgrounds/914-new'])
        self.assertEqual(changed,[('https://next.dnd.su/backgrounds/913-arfist','https://next.dnd.su/backgrounds/913-harper')])

    def test_extracts_only_direct_catalog_links(self):
        page='<a href="/species/gnome">Гном</a><a href="/species/gnome#detail">x</a><a href="https://example.com/species/other">x</a><a href="/species/">index</a>'
        self.assertEqual(module.page_links('species',page),{'https://next.dnd.su/species/gnome'})


if __name__=='__main__':
    unittest.main()
