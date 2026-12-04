#!/usr/bin/env python3
"""Prepares the fonts of a brand package for the Presentation Studio.

Only freely licensed fonts (SIL Open Font License or similar) belong into a brand package. This script turns a
variable or static source font into the few static weights the studio uses, as WOFF files:

  * instances of a variable font at the requested weights (fontTools.varLib.instancer)
  * Latin subset (Basic Latin, Latin-1, Latin Extended-A, punctuation, €), layout features kern/liga/tnum/calt
    plus the ones needed for accents; no hinting
  * names PowerPoint can embed: 400 and 700 form the family ("Inter" Regular/Bold), other weights get their own
    family name ("Inter Medium" Regular)
  * metrics.json: PANOSE and the corrections the PowerPoint export needs because PowerPoint applies neither
    tabular figures nor ligatures (spacing of each digit, width difference of each ligature, in em)

WOFF (zlib) rather than WOFF2: the browser can unpack WOFF itself, so one copy of the font serves the CSS and the
fonts embedded in exported PowerPoint files.

  python3 -I scripts/presentation-kit/prepare-fonts.py --source node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2 \
      --family Inter --weights 400,500,700 --prefix inter --out path/to/brand/fonts

Requires fontTools (pip install fonttools brotli).
"""
import argparse
import json
import os

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

UNICODES = (
    list(range(0x20, 0x7F)) + list(range(0xA0, 0x180)) + [0x131, 0x152, 0x153, 0x2BB, 0x2BC, 0x2C6, 0x2DA, 0x2DC, 0x218, 0x219, 0x21A, 0x21B]
    + list(range(0x2010, 0x2028)) + [0x2030, 0x2032, 0x2033, 0x2039, 0x203A, 0x2044, 0x20AC, 0x2122, 0x2190, 0x2191, 0x2192, 0x2193, 0x2212, 0x2215, 0x2264, 0x2265]
)
FEATURES = ['kern', 'liga', 'tnum', 'calt', 'ccmp', 'locl', 'mark', 'mkmk']
WEIGHT_NAMES = {100: 'Thin', 200: 'ExtraLight', 300: 'Light', 400: 'Regular', 500: 'Medium', 600: 'SemiBold', 700: 'Bold', 800: 'ExtraBold', 900: 'Black'}
LIGATURES = ['ffi', 'ffl', 'ff', 'fi', 'fl', 'ft', 'tt', 'fj']


def set_names(font, family, weight):
    """Legacy (Windows) names for PowerPoint, typographic names for everything else."""
    style = WEIGHT_NAMES.get(weight, str(weight))
    ribbi = weight in (400, 700)
    legacy_family = family if ribbi else f'{family} {style}'
    legacy_style = 'Bold' if weight == 700 else 'Regular'
    full = f'{family} {style}' if weight != 400 else family
    ps = f"{family.replace(' ', '')}-{style}"
    name = font['name']
    keep = [r for r in name.names if r.nameID in (0, 3, 5, 7, 8, 9, 11, 12, 13, 14)]
    name.names = keep
    for platform, enc, lang in ((3, 1, 0x409), (1, 0, 0)):
        name.setName(legacy_family, 1, platform, enc, lang)
        name.setName(legacy_style, 2, platform, enc, lang)
        name.setName(full, 4, platform, enc, lang)
        name.setName(ps, 6, platform, enc, lang)
        if not ribbi:
            name.setName(family, 16, platform, enc, lang)
            name.setName(style, 17, platform, enc, lang)
    os2 = font['OS/2']
    os2.usWeightClass = weight
    os2.fsSelection = (os2.fsSelection & ~0b1100001) | (0b100000 if weight == 700 else 0b1000000)
    font['head'].macStyle = 1 if weight == 700 else 0
    os2.fsType = 0  # installable embedding (OFL)


def glyph_box(font, name):
    glyf = font['glyf'] if 'glyf' in font else None
    adv, lsb = font['hmtx'][name]
    if glyf is not None:
        g = glyf[name]
        if not hasattr(g, 'xMin') or g.numberOfContours == 0:
            return adv, lsb, 0
        return adv, g.xMin, g.xMax - g.xMin
    return adv, lsb, 0


def single_subs(font, tag):
    out = {}
    gsub = font['GSUB'].table if 'GSUB' in font else None
    if not gsub:
        return out
    for record in gsub.FeatureList.FeatureRecord:
        if record.FeatureTag != tag:
            continue
        for index in record.Feature.LookupListIndex:
            for sub in gsub.LookupList.Lookup[index].SubTable:
                sub = getattr(sub, 'ExtSubTable', sub)
                if hasattr(sub, 'mapping'):
                    out.update(sub.mapping)
    return out


def ligature_subs(font):
    out = {}
    gsub = font['GSUB'].table if 'GSUB' in font else None
    if not gsub:
        return out
    for record in gsub.FeatureList.FeatureRecord:
        if record.FeatureTag != 'liga':
            continue
        for index in record.Feature.LookupListIndex:
            for sub in gsub.LookupList.Lookup[index].SubTable:
                sub = getattr(sub, 'ExtSubTable', sub)
                for first, ligs in getattr(sub, 'ligatures', {}).items():
                    for lig in ligs:
                        out[tuple([first] + list(lig.Component))] = lig.LigGlyph
    return out


def metrics(font):
    upm = font['head'].unitsPerEm
    cmap = font.getBestCmap()
    panose = font['OS/2'].panose
    pan = ''.join(f'{getattr(panose, k):02X}' for k in ('bFamilyType', 'bSerifStyle', 'bWeight', 'bProportion', 'bContrast', 'bStrokeVariation', 'bArmStyle', 'bLetterForm', 'bMidline', 'bXHeight'))
    tnum = {}
    subs = single_subs(font, 'tnum')
    for d in '0123456789':
        g = cmap.get(ord(d))
        t = subs.get(g)
        if not g or not t:
            continue
        adv_p, x_p, w_p = glyph_box(font, g)
        adv_t, x_t, w_t = glyph_box(font, t)
        before = (x_t - x_p) / upm
        after = ((adv_t - x_t - w_t) - (adv_p - x_p - w_p)) / upm
        if abs(before) > 0.0005 or abs(after) > 0.0005:
            tnum[d] = [round(before, 4), round(after, 4)]
    liga = {}
    ligs = ligature_subs(font)
    for text in LIGATURES:
        glyphs = tuple(cmap.get(ord(ch)) for ch in text)
        lig = ligs.get(glyphs)
        if None in glyphs or not lig:
            continue
        delta = (font['hmtx'][lig][0] - sum(font['hmtx'][g][0] for g in glyphs)) / upm
        if abs(delta) > 0.0005:
            liga[text] = round(delta, 4)
    return {'panose': pan, 'tnum': tnum, 'liga': liga}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--source', required=True)
    parser.add_argument('--family', required=True)
    parser.add_argument('--weights', default='400,500,700')
    parser.add_argument('--prefix', required=True)
    parser.add_argument('--out', required=True)
    args = parser.parse_args()
    os.makedirs(args.out, exist_ok=True)
    metrics_file = os.path.join(args.out, 'metrics.json')
    all_metrics = json.load(open(metrics_file)) if os.path.exists(metrics_file) else {}
    family_metrics = {}
    for weight in [int(w) for w in args.weights.split(',')]:
        font = TTFont(args.source)
        if 'fvar' in font:
            font = instancer.instantiateVariableFont(font, {'wght': weight}, updateFontNames=False)
        options = subset.Options()
        options.layout_features = FEATURES
        options.hinting = False
        options.desubroutinize = True
        options.name_IDs = ['*']
        options.name_languages = ['*']
        options.notdef_outline = True
        options.flavor = None
        subsetter = subset.Subsetter(options)
        subsetter.populate(unicodes=UNICODES)
        subsetter.subset(font)
        set_names(font, args.family, weight)
        family_metrics[str(weight)] = metrics(font)
        font.flavor = 'woff'
        target = os.path.join(args.out, f'{args.prefix}-{weight}.woff')
        font.save(target)
        print(f'{target}: {os.path.getsize(target) // 1024} KB, {len(font.getGlyphOrder())} glyphs')
    all_metrics[args.family] = family_metrics
    with open(metrics_file, 'w') as handle:
        json.dump(all_metrics, handle, indent=1, sort_keys=True)
        handle.write('\n')


if __name__ == '__main__':
    main()
