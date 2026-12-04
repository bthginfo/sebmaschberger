# Builds the Flyer Studio's font files in src/assets/flyer-fonts from the static Google Fonts TTFs of @expo-google-fonts/*.
# All families are licensed under the SIL Open Font License 1.1 (see src/assets/flyer-fonts/LICENSE.txt).
#
#   mkdir -p /tmp/fonts && cd /tmp/fonts && npm pack @expo-google-fonts/inter … (one package per family below)
#   for t in *.tgz; do mkdir -p "${t%.tgz}" && tar xzf "$t" -C "${t%.tgz}"; done
#   python3 -I scripts/flyers/subset-fonts.py /tmp/fonts src/assets/flyer-fonts [family …]
#
# A folder of earlier subsets named <id>-<weight>-<normal|italic>.ttf works as a source, too (subsetting again only
# drops characters): python3 -I scripts/flyers/subset-fonts.py --ttf <folder> src/assets/flyer-fonts [family …]
#
# Each face becomes <id>-<weight>-<normal|italic>.ttf: Basic Latin, Latin-1, Latin Extended-A, Romanian comma letters
# and typographic punctuation, no hinting, only the layout features the editor and the PDF use (kerning, marks).
# preview/<id>.woff2 holds only the letters of the font's name for the font picker. Needs fontTools with brotli
# (pip install fonttools brotli). Families and weights must match FLYER_FONTS in src/lib/flyers/fonts.ts.
import glob, os, subprocess, sys

UNICODES = "U+0020-007E,U+00A0-017F,U+0218-021B,U+0259,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0300-0308,U+1E9E,U+2010-2027,U+2030-203A,U+2044,U+20AC,U+2116,U+2122,U+2190-2193,U+2212,U+2215,U+2713"
FEATURES = "kern,locl,ccmp,mark,mkmk"
NAMES = {100: "100Thin", 200: "200ExtraLight", 300: "300Light", 400: "400Regular", 500: "500Medium", 600: "600SemiBold", 700: "700Bold", 800: "800ExtraBold", 900: "900Black"}
# id: (label, expo package id, weights, italic)
FAMILIES = {
  "inter": ("Inter", "inter", [400, 600, 800], True),
  "manrope": ("Manrope", "manrope", [400, 600, 800], False),
  "dm-sans": ("DM Sans", "dm-sans", [400, 500, 700], True),
  "outfit": ("Outfit", "outfit", [400, 600, 800], False),
  "archivo": ("Archivo", "archivo", [400, 600, 800], True),
  "space-grotesk": ("Space Grotesk", "space-grotesk", [400, 700], False),
  "poppins": ("Poppins", "poppins", [400, 600], True),
  "montserrat": ("Montserrat", "montserrat", [400, 600, 800], True),
  "open-sans": ("Open Sans", "open-sans", [400, 700], True),
  "lato": ("Lato", "lato", [400, 700, 900], True),
  "raleway": ("Raleway", "raleway", [400, 700], True),
  "work-sans": ("Work Sans", "work-sans", [400, 600], True),
  "nunito": ("Nunito", "nunito", [400, 800], True),
  "ibm-plex-sans": ("IBM Plex Sans", "ibm-plex-sans", [400, 600], True),
  "atkinson": ("Atkinson Hyperlegible", "atkinson-hyperlegible", [400, 700], True),
  "fraunces": ("Fraunces", "fraunces", [400, 700, 900], True),
  "playfair-display": ("Playfair Display", "playfair-display", [400, 700, 900], True),
  "cormorant-garamond": ("Cormorant Garamond", "cormorant-garamond", [500, 700], True),
  "bodoni-moda": ("Bodoni Moda", "bodoni-moda", [400, 700], True),
  "source-serif": ("Source Serif", "source-serif-4", [400, 700], True),
  "lora": ("Lora", "lora", [400, 700], True),
  "libre-baskerville": ("Libre Baskerville", "libre-baskerville", [400, 700], True),
  "eb-garamond": ("EB Garamond", "eb-garamond", [400, 600], True),
  "ibm-plex-serif": ("IBM Plex Serif", "ibm-plex-serif", [400, 600], True),
  "cinzel": ("Cinzel", "cinzel", [400, 700], False),
  "abril-fatface": ("Abril Fatface", "abril-fatface", [400], False),
  "dm-serif-display": ("DM Serif Display", "dm-serif-display", [400], True),
  "bebas-neue": ("Bebas Neue", "bebas-neue", [400], False),
  "anton": ("Anton", "anton", [400], False),
  "oswald": ("Oswald", "oswald", [400, 600], False),
  "barlow-condensed": ("Barlow Condensed", "barlow-condensed", [500, 700], True),
  "archivo-narrow": ("Archivo Narrow", "archivo-narrow", [400, 700], True),
  "caveat": ("Caveat", "caveat", [400, 700], False),
  "dancing-script": ("Dancing Script", "dancing-script", [400, 700], False),
  "kalam": ("Kalam", "kalam", [400, 700], False),
  "great-vibes": ("Great Vibes", "great-vibes", [400], False),
  "fira-code": ("Fira Code", "fira-code", [400, 600], False),
}

def subset(source, target):
  subprocess.run(["pyftsubset", source, f"--output-file={target}", f"--unicodes={UNICODES}", f"--layout-features={FEATURES}",
    "--no-hinting", "--desubroutinize", "--name-IDs=*", "--name-legacy", "--name-languages=*", "--notdef-outline"], check=True)

def preview(target, fid, label):
  files = sorted(glob.glob(f"{target}/{fid}-*-normal.ttf"), key=lambda name: abs(int(name.split("-")[-2]) - 400))
  subprocess.run(["pyftsubset", files[0], f"--output-file={target}/preview/{fid}.woff2", f"--text={label}", "--flavor=woff2",
    "--layout-features=kern", "--no-hinting", "--name-IDs=0,1,2,3,4,5,6,13,14", "--notdef-outline"], check=True)

def source_face(source, ttf, package, fid, weight, style):
  if ttf:
    found = f"{source}/{fid}-{weight}-{style}.ttf"
    if not os.path.exists(found): raise SystemExit(f"missing {found}")
    return found
  directory = glob.glob(f"{source}/expo-google-fonts-{package}-*/package")[0]
  name = NAMES[weight] + ("_Italic" if style == "italic" else "")
  found = glob.glob(f"{directory}/{name}/*_{name}.ttf")
  if len(found) != 1: raise SystemExit(f"{fid} {weight} {style}: {found}")
  return found[0]

def main():
  args = sys.argv[1:]
  ttf = args[:1] == ["--ttf"]
  if ttf: args = args[1:]
  source, target = args[0], args[1]
  os.makedirs(f"{target}/preview", exist_ok=True)
  for fid in args[2:] or list(FAMILIES):
    label, package, weights, italic = FAMILIES[fid]
    for weight in weights:
      for style in (["normal", "italic"] if italic else ["normal"]):
        subset(source_face(source, ttf, package, fid, weight, style), f"{target}/{fid}-{weight}-{style}.ttf")
    preview(target, fid, label)
    print(fid, "ok")

if __name__ == "__main__":
  main()
