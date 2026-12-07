#!/usr/bin/env python3
"""Pravne stranice za aplikaciju (mobile/src/legal/*.tsx) prave se iz istih fajlova kao na webu
(app/privatnost, app/uslovi, app/povrat-novca), da tekst bude isti. Pokreni nakon izmjene teksta.
CI provjerava da su fajlovi u aplikaciji isti kao ono što ova skripta napravi."""
import re, sys, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
PAGES = {'privatnost': 'Privatnost', 'uslovi': 'Uslovi', 'povrat-novca': 'PovratNovca'}
APP_ROUTES = {'/povrat-novca': '/povrat-novca', '/uslovi': '/uslovi', '/privatnost': '/privatnost'}

def convert(src: str) -> str:
    start = src.index('<LegalPage')
    end = src.rindex('/>') + 2
    jsx = src[start:end]
    jsx = jsx.replace('<LegalPage', '<LegalPage')
    jsx = re.sub(r'<p>', '<T>', jsx)
    jsx = jsx.replace('</p>', '</T>')
    jsx = re.sub(r'<b className="([^"]*)">', r'<T cls="font-bold \1">', jsx)
    jsx = jsx.replace('<b>', '<T cls="font-bold">').replace('</b>', '</T>')
    def link(m):
        attrs = m.group(1)
        href = re.search(r'href="([^"]*)"', attrs).group(1)
        if href.startswith('mailto:') or href.startswith('http'):
            return f'<T cls="text-blue-400" onPress={{() => Linking.openURL("{href}")}}>'
        if href in APP_ROUTES:
            return f'<T cls="text-blue-400" onPress={{() => router.push("{APP_ROUTES[href]}")}}>'
        # Cjenovnik se u aplikaciji ne prikazuje (pravila trgovina): samo tekst.
        return '<T>'
    jsx = re.sub(r'<a ([^>]*)>', link, jsx)
    jsx = jsx.replace('</a>', '</T>')
    return jsx

def build(slug: str, name: str) -> str:
    src = (ROOT / 'app' / slug / 'page.tsx').read_text()
    jsx = convert(src)
    return f"""// NE MIJENJATI RUČNO: napravljeno iz app/{slug}/page.tsx (scripts/gen-mobile-legal.py).
import React from 'react';
import {{ Linking }} from 'react-native';
import {{ router }} from 'expo-router';
import {{ T }} from '../ui';
import LegalPage from './LegalPage';

export default function {name}() {{
  return (
    {jsx}
  );
}}
"""

def main():
    check = '--check' in sys.argv
    bad = False
    for slug, name in PAGES.items():
        out = build(slug, name)
        path = ROOT / 'mobile' / 'src' / 'legal' / f'{name}.tsx'
        if check:
            if not path.exists() or path.read_text() != out:
                print(f'::error::{path.relative_to(ROOT)} nije isti kao app/{slug}/page.tsx. Pokreni python3 scripts/gen-mobile-legal.py')
                bad = True
        else:
            path.write_text(out)
    sys.exit(1 if bad else 0)

main()
