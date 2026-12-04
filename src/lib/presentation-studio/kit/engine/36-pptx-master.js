/* PowerPoint master from the brand package. Instead of shipping a template file, the export writes theme, slide master,
   layouts (dark and light) and notes master from the brand's colours, fonts and logo. Fonts are embedded from the
   @font-face data of this document (WOFF or TTF/OTF, converted to the EOT container PowerPoint expects). */

const PX_LAYOUTS = [
  // [German name, English name, kind, light]
  ['Titel dunkel', 'Title dark', 'title', false],
  ['Titel hell', 'Title light', 'title', true],
  ['Kapitel dunkel', 'Section dark', 'chapter', false],
  ['Kapitel hell', 'Section light', 'chapter', true],
  ['Titel und Inhalt dunkel', 'Title and content dark', 'content', false],
  ['Titel und Inhalt hell', 'Title and content light', 'content', true],
  ['Nur Titel dunkel', 'Title only dark', 'titleOnly', false],
  ['Nur Titel hell', 'Title only light', 'titleOnly', true],
  ['Abschluss dunkel', 'Closing dark', 'closing', false],
  ['Abschluss hell', 'Closing light', 'closing', true],
  ['Leer', 'Blank', 'blank', false],
];
const PX_LAYOUTS_EN = Object.fromEntries(PX_LAYOUTS.map(([de, en]) => [de, en]));
const PX_SLIDE_W = 12192000;
const PX_SLIDE_H = 6858000;
const PX_REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PX_CT = 'application/vnd.openxmlformats-officedocument.presentationml';

const pxCssHex = value => {
  const rgba = parseCssColor(String(value || '')) || [0, 0, 0, 1];
  return rgba.slice(0, 3).map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('').toUpperCase();
};
const pxBrandColor = (mode, name, fallback) => (BRAND.colors && BRAND.colors[mode] && BRAND.colors[mode][name]) || fallback;
const pxSansFamily = () => String(BRAND.fonts?.sans?.pptx?.regular || BRAND.fonts?.sans?.family || 'Arial');
const pxMonoFamily = () => String(BRAND.fonts?.mono?.pptx?.regular || BRAND.fonts?.mono?.family || 'Consolas');

function pxThemeXml(name) {
  const dark = mode => key => pxCssHex(pxBrandColor(mode, key, '#000000'));
  const d = dark('dark');
  const l = dark('light');
  const chart = (BRAND.colors?.light?.chart || []).map(pxCssHex);
  const accents = [l('blue'), l('accent'), chart[2] || l('accentStrong'), chart[3] || d('accent'), l('teal'), l('amber')];
  const font = pxEsc(pxSansFamily());
  const scheme = `<a:clrScheme name="${pxEsc(BRAND_NAME)}"><a:dk1><a:srgbClr val="${l('ink')}"/></a:dk1><a:lt1><a:srgbClr val="FFFFFF"/></a:lt1><a:dk2><a:srgbClr val="${d('bg')}"/></a:dk2><a:lt2><a:srgbClr val="${l('bgBottom')}"/></a:lt2>${accents.map((c, i) => `<a:accent${i + 1}><a:srgbClr val="${c}"/></a:accent${i + 1}>`).join('')}<a:hlink><a:srgbClr val="${l('accent')}"/></a:hlink><a:folHlink><a:srgbClr val="${l('accentStrong')}"/></a:folHlink></a:clrScheme>`;
  const fonts = `<a:fontScheme name="${pxEsc(BRAND_NAME)}"><a:majorFont><a:latin typeface="${font}"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont><a:minorFont><a:latin typeface="${font}"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont></a:fontScheme>`;
  const fill = '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>';
  const line = w => `<a:ln w="${w}" cap="flat" cmpd="sng" algn="ctr">${fill}<a:prstDash val="solid"/><a:miter lim="800000"/></a:ln>`;
  const fmt = `<a:fmtScheme name="${pxEsc(BRAND_NAME)}"><a:fillStyleLst>${fill}${fill}${fill}</a:fillStyleLst><a:lnStyleLst>${line(6350)}${line(12700)}${line(19050)}</a:lnStyleLst><a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst><a:bgFillStyleLst>${fill}${fill}${fill}</a:bgFillStyleLst></a:fmtScheme>`;
  return `${PX_XML}<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="${pxEsc(name)}"><a:themeElements>${scheme}${fonts}${fmt}</a:themeElements><a:objectDefaults/><a:extraClrSchemeLst/></a:theme>`;
}

const pxLevels = (size, color, extra = '') =>
  Array.from({ length: 9 }, (_, i) => `<a:lvl${i + 1}pPr marL="${i ? i * 342900 : 0}" indent="0" algn="l" defTabSz="914400" rtl="0" eaLnBrk="1" latinLnBrk="0" hangingPunct="1"><a:lnSpc><a:spcPct val="${extra ? 95000 : 110000}"/></a:lnSpc><a:spcBef><a:spcPts val="${i ? 400 : 0}"/></a:spcBef><a:buNone/><a:defRPr sz="${Math.max(1000, size - i * 200)}" kern="1200"${extra}>${color}<a:latin typeface="+mn-lt"/><a:ea typeface="+mn-ea"/><a:cs typeface="+mn-cs"/></a:defRPr></a:lvl${i + 1}pPr>`).join('');

/** One placeholder shape (title, subtitle or body) in EMU. */
function pxPh(id, type, name, x, y, w, h, idx = null, anchor = 'b') {
  const ph = `<p:ph${type ? ` type="${type}"` : ''}${idx !== null ? ` idx="${idx}"` : ''}/>`;
  return `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${pxEsc(name)}"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr>${ph}</p:nvPr></p:nvSpPr><p:spPr><a:xfrm><a:off x="${pxE(x)}" y="${pxE(y)}"/><a:ext cx="${pxE(w)}" cy="${pxE(h)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr><p:txBody><a:bodyPr vert="horz" wrap="square" lIns="0" tIns="0" rIns="0" bIns="0" anchor="${anchor}"><a:normAutofit/></a:bodyPr><a:lstStyle/><a:p><a:endParaRPr lang="de-DE"/></a:p></p:txBody></p:sp>`;
}

const pxTree = shapes => `<p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>${shapes}</p:spTree>`;
const pxBgFill = light => `<p:bg><p:bgPr>${light ? `<a:gradFill rotWithShape="1"><a:gsLst><a:gs pos="0"><a:srgbClr val="FFFFFF"/></a:gs><a:gs pos="100000"><a:srgbClr val="${pxCssHex(pxBrandColor('light', 'bgBottom', '#eef2f7'))}"/></a:gs></a:gsLst><a:lin ang="5400000" scaled="0"/></a:gradFill>` : `<a:gradFill rotWithShape="1"><a:gsLst><a:gs pos="0"><a:srgbClr val="${pxCssHex(pxBrandColor('dark', 'bgTop', '#10213a'))}"/></a:gs><a:gs pos="58000"><a:srgbClr val="${pxCssHex(pxBrandColor('dark', 'bg', '#0b1628'))}"/></a:gs><a:gs pos="100000"><a:srgbClr val="${pxCssHex(pxBrandColor('dark', 'bgBottom', '#070e1a'))}"/></a:gs></a:gsLst><a:lin ang="5400000" scaled="0"/></a:gradFill>`}<a:effectLst/></p:bgPr></p:bg>`;
// Dark layouts paint text in light 1 on the dark background colour (dark 2).
const PX_DARK_MAP = '<p:clrMapOvr><a:overrideClrMapping bg1="dk2" tx1="lt1" bg2="dk1" tx2="lt2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/></p:clrMapOvr>';

function pxLayoutXml([de, en, kind, light], lang, logoRid) {
  const shapes = [];
  const left = 140;
  const width = 1640;
  if (kind === 'title') {
    shapes.push(pxPh(2, 'ctrTitle', T('Titel', 'Title'), left, 330, 1400, 300, null, 'b'));
    shapes.push(pxPh(3, 'subTitle', T('Untertitel', 'Subtitle'), left, 660, 1400, 160, 1, 't'));
  } else if (kind === 'chapter') {
    shapes.push(pxPh(2, 'title', T('Titel', 'Title'), left, 380, 1400, 260, null, 'b'));
    shapes.push(pxPh(3, 'body', T('Text', 'Text'), left, 670, 1400, 120, 1, 't'));
  } else if (kind === 'content') {
    shapes.push(pxPh(2, 'title', T('Titel', 'Title'), left, 150, width, 150));
    shapes.push(pxPh(3, null, T('Inhalt', 'Content'), left, 340, width, 600, 1, 't'));
  } else if (kind === 'titleOnly') {
    shapes.push(pxPh(2, 'title', T('Titel', 'Title'), left, 150, width, 150));
  } else if (kind === 'closing') {
    shapes.push(pxPh(2, 'title', T('Titel', 'Title'), left, 300, 1400, 260, null, 'b'));
    shapes.push(pxPh(3, 'body', T('Kontakt', 'Contact'), left, 600, 1400, 220, 1, 't'));
  }
  if (logoRid && kind !== 'blank') shapes.push(pxLogoPic(9, logoRid));
  const name = lang === 'de' ? de : en;
  const type = { title: 'title', chapter: 'secHead', content: 'obj', titleOnly: 'titleOnly', closing: 'title', blank: 'blank' }[kind];
  return `${PX_XML}<p:sldLayout ${PX_NS} type="${type}" preserve="1"><p:cSld name="${pxEsc(name)}">${kind === 'blank' ? '' : pxBgFill(light)}${pxTree(shapes.join(''))}</p:cSld>${light || kind === 'blank' ? '<p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>' : PX_DARK_MAP}</p:sldLayout>`;
}

function pxLogoPic(id, rid) {
  const size = (BRAND.logo && (BRAND.logo.mark ? BRAND.logo.markSize : BRAND.logo.size)) || { w: 40, h: 40 };
  const h = 40;
  const w = Math.min(220, Math.max(24, Math.round((h * (size.w || 1)) / (size.h || 1))));
  return `<p:pic><p:nvPicPr><p:cNvPr id="${id}" name="Logo" descr="${pxEsc(BRAND_NAME)}"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr userDrawn="1"/></p:nvPicPr><p:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr><a:xfrm><a:off x="${pxE(140)}" y="${pxE(48)}"/><a:ext cx="${pxE(w)}" cy="${pxE(h)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>`;
}

function pxMasterXml(lang) {
  const ink = '<a:solidFill><a:schemeClr val="tx1"/></a:solidFill>';
  const soft = '<a:solidFill><a:schemeClr val="tx1"><a:lumMod val="75000"/><a:lumOff val="25000"/></a:schemeClr></a:solidFill>';
  const shapes = pxPh(2, 'title', T('Titel', 'Title'), 140, 150, 1640, 150) + pxPh(3, 'body', T('Text', 'Text'), 140, 340, 1640, 600, 1, 't');
  const layoutIds = PX_LAYOUTS.map((_, i) => `<p:sldLayoutId id="${2147483649 + i}" r:id="rId${i + 1}"/>`).join('');
  return `${PX_XML}<p:sldMaster ${PX_NS}><p:cSld>${pxBgFill(true)}${pxTree(shapes)}</p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst>${layoutIds}</p:sldLayoutIdLst><p:txStyles><p:titleStyle><a:lvl1pPr algn="l" defTabSz="914400" rtl="0" eaLnBrk="1" latinLnBrk="0" hangingPunct="1"><a:lnSpc><a:spcPct val="95000"/></a:lnSpc><a:spcBef><a:spcPct val="0"/></a:spcBef><a:buNone/><a:defRPr sz="4400" b="1" kern="1200" spc="-60">${ink}<a:latin typeface="+mj-lt"/><a:ea typeface="+mj-ea"/><a:cs typeface="+mj-cs"/></a:defRPr></a:lvl1pPr></p:titleStyle><p:bodyStyle>${pxLevels(2000, soft)}</p:bodyStyle><p:otherStyle>${pxLevels(1800, ink)}</p:otherStyle></p:txStyles></p:sldMaster>`;
}

function pxNotesMasterXml() {
  return `${PX_XML}<p:notesMaster ${PX_NS}><p:cSld><p:bg><p:bgRef idx="1001"><a:schemeClr val="bg1"/></p:bgRef></p:bg>${pxTree(`<p:sp><p:nvSpPr><p:cNvPr id="2" name="Slide Image Placeholder 1"/><p:cNvSpPr><a:spLocks noGrp="1" noRot="1" noChangeAspect="1"/></p:cNvSpPr><p:nvPr><p:ph type="sldImg" idx="2"/></p:nvPr></p:nvSpPr><p:spPr><a:xfrm><a:off x="381000" y="685800"/><a:ext cx="6096000" cy="3429000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/><a:ln w="12700"><a:solidFill><a:prstClr val="black"/></a:solidFill></a:ln></p:spPr></p:sp><p:sp><p:nvSpPr><p:cNvPr id="3" name="Notes Placeholder 2"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="body" sz="quarter" idx="3"/></p:nvPr></p:nvSpPr><p:spPr><a:xfrm><a:off x="685800" y="4343400"/><a:ext cx="5486400" cy="4114800"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr><p:txBody><a:bodyPr vert="horz" lIns="91440" tIns="45720" rIns="91440" bIns="45720" rtlCol="0"/><a:lstStyle/><a:p><a:endParaRPr lang="de-DE"/></a:p></p:txBody></p:sp>`)}</p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:notesStyle>${pxLevels(1200, '<a:solidFill><a:schemeClr val="tx1"/></a:solidFill>')}</p:notesStyle></p:notesMaster>`;
}

/** All master parts of the package (slides, media and fonts are added by pxPackage). */
async function pxMasterFiles(lang) {
  const files = new Map();
  const enc = new TextEncoder();
  const put = (name, xml) => files.set(name, typeof xml === 'string' ? enc.encode(xml) : xml);
  const rels = list => `${PX_XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${list.map(([id, type, target]) => `<Relationship Id="${id}" Type="${type.startsWith('http') ? type : `${PX_REL}/${type}`}" Target="${target}"/>`).join('')}</Relationships>`;
  // Logos for the layouts: the light-background and the dark-background variant, rendered to PNG.
  const raster = async src => {
    if (!src) return null;
    try {
      const img = new Image();
      img.src = src;
      await img.decode();
      const scale = Math.min(8, 640 / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round((img.naturalWidth || 200) * scale));
      canvas.height = Math.max(1, Math.round((img.naturalHeight || 80) * scale));
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      return await pxBytes(await pxBlob(canvas, 'image/png'));
    } catch {
      return null;
    }
  };
  const logoLight = await raster(LOGO_LIGHT);
  const logoDark = LOGO_LIGHT === LOGO ? logoLight : await raster(LOGO);
  if (logoLight) put('ppt/media/brand-logo-light.png', logoLight);
  if (logoDark && logoDark !== logoLight) put('ppt/media/brand-logo-dark.png', logoDark);
  put('[Content_Types].xml', `${PX_XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/ppt/presentation.xml" ContentType="${PX_CT}.presentation.main+xml"/><Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="${PX_CT}.slideMaster+xml"/>${PX_LAYOUTS.map((_, i) => `<Override PartName="/ppt/slideLayouts/slideLayout${i + 1}.xml" ContentType="${PX_CT}.slideLayout+xml"/>`).join('')}<Override PartName="/ppt/notesMasters/notesMaster1.xml" ContentType="${PX_CT}.notesMaster+xml"/><Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/><Override PartName="/ppt/theme/theme2.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/><Override PartName="/ppt/presProps.xml" ContentType="${PX_CT}.presProps+xml"/><Override PartName="/ppt/viewProps.xml" ContentType="${PX_CT}.viewProps+xml"/><Override PartName="/ppt/tableStyles.xml" ContentType="${PX_CT}.tableStyles+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/></Types>`);
  put('_rels/.rels', rels([['rId1', 'officeDocument', 'ppt/presentation.xml'], ['rId2', 'http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties', 'docProps/core.xml'], ['rId3', 'extended-properties', 'docProps/app.xml']]));
  const now = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
  put('docProps/core.xml', `${PX_XML}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title></dc:title><dc:creator>${pxEsc(BRAND_NAME)}</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${now}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${now}</dcterms:modified></cp:coreProperties>`);
  put('docProps/app.xml', `${PX_XML}<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes"><Application>${pxEsc(BRAND_NAME)} Presentation Studio</Application><PresentationFormat>${T('Breitbild', 'Widescreen')}</PresentationFormat><Slides>0</Slides><Notes>0</Notes><HiddenSlides>0</HiddenSlides><Company>${pxEsc(BRAND.legalName || BRAND_NAME)}</Company></Properties>`);
  const masterRels = PX_LAYOUTS.map((_, i) => [`rId${i + 1}`, 'slideLayout', `../slideLayouts/slideLayout${i + 1}.xml`]);
  masterRels.push([`rId${PX_LAYOUTS.length + 1}`, 'theme', '../theme/theme1.xml']);
  put('ppt/slideMasters/slideMaster1.xml', pxMasterXml(lang));
  put('ppt/slideMasters/_rels/slideMaster1.xml.rels', rels(masterRels));
  PX_LAYOUTS.forEach((layout, i) => {
    const list = [['rId1', 'slideMaster', '../slideMasters/slideMaster1.xml']];
    // Light layouts carry the logo for light backgrounds, dark layouts the one for dark backgrounds.
    const logo = layout[3] ? logoLight && 'brand-logo-light.png' : logoDark && (logoDark === logoLight ? 'brand-logo-light.png' : 'brand-logo-dark.png');
    if (logo) list.push(['rId2', 'image', `../media/${logo}`]);
    put(`ppt/slideLayouts/slideLayout${i + 1}.xml`, pxLayoutXml(layout, 'de', logo ? 'rId2' : null));
    put(`ppt/slideLayouts/_rels/slideLayout${i + 1}.xml.rels`, rels(list));
  });
  put('ppt/theme/theme1.xml', pxThemeXml(BRAND_NAME));
  put('ppt/theme/theme2.xml', pxThemeXml(`${BRAND_NAME} Notes`));
  put('ppt/notesMasters/notesMaster1.xml', pxNotesMasterXml());
  put('ppt/notesMasters/_rels/notesMaster1.xml.rels', rels([['rId1', 'theme', '../theme/theme2.xml']]));
  put('ppt/presProps.xml', `${PX_XML}<p:presentationPr ${PX_NS}/>`);
  put('ppt/viewProps.xml', `${PX_XML}<p:viewPr ${PX_NS}><p:normalViewPr><p:restoredLeft sz="15620"/><p:restoredTop sz="94660"/></p:normalViewPr><p:gridSpacing cx="76200" cy="76200"/></p:viewPr>`);
  put('ppt/tableStyles.xml', `${PX_XML}<a:tblStyleLst xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" def="{5C22544A-7EE6-4342-B048-85BDC9FD1C3A}"/>`);
  put('ppt/_rels/presentation.xml.rels', rels([['rId1', 'slideMaster', 'slideMasters/slideMaster1.xml'], ['rId2', 'notesMaster', 'notesMasters/notesMaster1.xml'], ['rId3', 'theme', 'theme/theme1.xml'], ['rId4', 'presProps', 'presProps.xml'], ['rId5', 'viewProps', 'viewProps.xml'], ['rId6', 'tableStyles', 'tableStyles.xml']]));
  put('ppt/presentation.xml', `${PX_XML}<p:presentation ${PX_NS} saveSubsetFonts="1"><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:notesMasterIdLst><p:notesMasterId r:id="rId2"/></p:notesMasterIdLst><p:sldSz cx="${PX_SLIDE_W}" cy="${PX_SLIDE_H}"/><p:notesSz cx="6858000" cy="9144000"/><p:defaultTextStyle>${pxLevels(1800, '<a:solidFill><a:schemeClr val="tx1"/></a:solidFill>')}</p:defaultTextStyle></p:presentation>`);
  return files;
}

/* Fonts ---------------------------------------------------------------------------------------------- */
/** Brand faces as declared in the brand package: [{ role, family, weight, italic, metrics }]. */
function pxBrandFaces() {
  const out = [];
  for (const role of ['sans', 'mono']) {
    const font = BRAND.fonts && BRAND.fonts[role];
    if (!font || !font.family) continue;
    for (const face of font.faces || []) {
      const weight = Number(face.weight) || 400;
      out.push({ role, family: font.family, weight, italic: face.style === 'italic', pptx: font.pptx || {}, metrics: (font.metrics && font.metrics[String(weight)]) || {} });
    }
  }
  return out;
}

/** PowerPoint name of a face without reading its file (fallback when the font data cannot be read). */
function pxNamedFace(face) {
  const p = face.pptx;
  const typeface = face.weight >= 600 ? p.bold || p.regular || face.family : face.weight >= 500 && p.medium ? p.medium : p.regular || face.family;
  return { typeface, style: face.weight >= 600 && (p.bold || !p.regular || p.bold === p.regular) ? 'bold' : 'regular' };
}

/**
 * Faces ready for the export: names from the font files themselves (legacy family and style, as PowerPoint matches
 * embedded fonts by them), EOT data for embedding and the metric corrections. Loaded once per export.
 */
let PX_FACES = null;
async function pxLoadFaces() {
  const faces = [];
  for (const face of pxBrandFaces()) {
    let named = pxNamedFace(face);
    let data = null;
    let panose = face.metrics.panose || '';
    const src = pxFontSource(face.family, face.weight, face.italic);
    if (src) {
      try {
        const comma = src.indexOf(',');
        const bytes = /;base64$/i.test(src.slice(0, comma)) ? pxB64(src.slice(comma + 1)) : new TextEncoder().encode(decodeURIComponent(src.slice(comma + 1)));
        const sfnt = await pxSfnt(bytes);
        const eot = sfnt && pxEot(sfnt);
        if (eot) {
          data = eot.data;
          named = { typeface: eot.family || named.typeface, style: /bold/i.test(eot.style) ? 'bold' : 'regular' };
          panose ||= eot.panose;
        }
      } catch (error) {
        console.warn('PowerPoint export: font not readable', face.family, face.weight, error);
      }
    }
    faces.push({ ...face, ...named, panose: panose || '00000000000000000000', pitch: face.role === 'mono' ? 49 : 34, data, tnum: face.metrics.tnum || {}, liga: face.metrics.liga || {} });
  }
  PX_FACES = faces;
  return faces;
}

/** PowerPoint font of a computed CSS font: the brand face nearest in weight, anything else by its own name. */
function pxFontFor(family, weight, metric) {
  const name = String(family || '').split(',')[0].replace(/['"]/g, '').trim();
  const faces = (PX_FACES || pxBrandFaces().map(face => ({ ...face, ...pxNamedFace(face) }))).filter(face => !face.italic && face.family.toLowerCase() === name.toLowerCase());
  if (!faces.length) return { font: name, bold: weight >= 600, metric };
  const face = faces.reduce((best, f) => (Math.abs(f.weight - weight) < Math.abs(best.weight - weight) ? f : best), faces[0]);
  // A real bold face is written as bold; a heavier face of its own family (e.g. "Inter ExtraBold") stays regular.
  return { font: face.typeface, bold: face.style === 'bold', metric };
}

/** Bytes of a @font-face source of this document (data URL), found through the CSSOM. */
function pxFontSource(family, weight, italic = false) {
  for (const sheet of document.styleSheets) {
    let rules;
    try {
      rules = sheet.cssRules;
    } catch {
      continue;
    }
    for (const rule of rules) {
      if (!(rule instanceof CSSFontFaceRule)) continue;
      const fam = rule.style.getPropertyValue('font-family').replace(/['"]/g, '').trim();
      if (fam.toLowerCase() !== String(family).toLowerCase()) continue;
      const w = Number.parseInt(rule.style.getPropertyValue('font-weight'), 10) || 400;
      const style = rule.style.getPropertyValue('font-style') || 'normal';
      if (w !== weight || (style === 'italic') !== italic) continue;
      const src = rule.style.getPropertyValue('src').match(/url\(\s*["']?(data:[^"')]+)["']?\s*\)/);
      if (src) return src[1];
    }
  }
  return '';
}

/** WOFF (zlib tables) to a plain sfnt; TTF/OTF pass through; WOFF2 cannot be read here (no Brotli in the browser). */
async function pxSfnt(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const sig = view.getUint32(0);
  if (sig === 0x00010000 || sig === 0x4f54544f || sig === 0x74727565) return bytes;
  if (sig !== 0x774f4646) return null;
  const numTables = view.getUint16(12);
  const tables = [];
  for (let i = 0; i < numTables; i += 1) {
    const at = 44 + i * 20;
    const tag = view.getUint32(at);
    const offset = view.getUint32(at + 4);
    const compLength = view.getUint32(at + 8);
    const origLength = view.getUint32(at + 12);
    const checksum = view.getUint32(at + 16);
    let data = bytes.subarray(offset, offset + compLength);
    if (compLength < origLength) data = await pxPipe(data, new DecompressionStream('deflate'));
    tables.push({ tag, checksum, data });
  }
  tables.sort((a, b) => a.tag - b.tag);
  let size = 12 + numTables * 16;
  for (const t of tables) size += (t.data.length + 3) & ~3;
  const out = new Uint8Array(size);
  const ov = new DataView(out.buffer);
  ov.setUint32(0, view.getUint32(4));
  ov.setUint16(4, numTables);
  let power = 1;
  let log = 0;
  while (power * 2 <= numTables) {
    power *= 2;
    log += 1;
  }
  ov.setUint16(6, power * 16);
  ov.setUint16(8, log);
  ov.setUint16(10, numTables * 16 - power * 16);
  let offset = 12 + numTables * 16;
  tables.forEach((t, i) => {
    const at = 12 + i * 16;
    ov.setUint32(at, t.tag);
    ov.setUint32(at + 4, t.checksum);
    ov.setUint32(at + 8, offset);
    ov.setUint32(at + 12, t.data.length);
    out.set(t.data, offset);
    offset += (t.data.length + 3) & ~3;
  });
  return out;
}

/** Embedded OpenType container (version 0x00020001, uncompressed) around a TrueType/OpenType font. */
function pxEot(sfnt) {
  const view = new DataView(sfnt.buffer, sfnt.byteOffset, sfnt.byteLength);
  const tables = new Map();
  const count = view.getUint16(4);
  for (let i = 0; i < count; i += 1) {
    const at = 12 + i * 16;
    tables.set(String.fromCharCode(...sfnt.subarray(at, at + 4)), { offset: view.getUint32(at + 8), length: view.getUint32(at + 12) });
  }
  const os2 = tables.get('OS/2');
  const head = tables.get('head');
  const name = tables.get('name');
  if (!os2 || !head || !name) return null;
  const o = os2.offset;
  const names = {};
  const nCount = view.getUint16(name.offset + 2);
  const strings = name.offset + view.getUint16(name.offset + 4);
  for (let i = 0; i < nCount; i += 1) {
    const at = name.offset + 6 + i * 12;
    const [platform, encoding, , id, length, offset] = [0, 2, 4, 6, 8, 10].map(k => view.getUint16(at + k));
    if (platform !== 3 || (encoding !== 1 && encoding !== 0) || names[id] !== undefined) continue;
    let text = '';
    for (let k = 0; k < length; k += 2) text += String.fromCharCode(view.getUint16(strings + offset + k));
    names[id] = text;
  }
  const utf16 = text => {
    const b = new Uint8Array(text.length * 2);
    for (let i = 0; i < text.length; i += 1) {
      b[i * 2] = text.charCodeAt(i) & 0xff;
      b[i * 2 + 1] = text.charCodeAt(i) >> 8;
    }
    return b;
  };
  const strs = [names[1] || '', names[2] || '', names[5] || '', names[4] || ''].map(utf16);
  // 80 fixed bytes, then per name: padding (2), size (2), UTF-16LE text; then padding and an empty root string (4).
  const headerSize = 80 + strs.reduce((sum, s) => sum + 4 + s.length, 0) + 4;
  const out = new Uint8Array(headerSize + sfnt.length);
  const ev = new DataView(out.buffer);
  ev.setUint32(0, out.length, true);
  ev.setUint32(4, sfnt.length, true);
  ev.setUint32(8, 0x00020001, true);
  ev.setUint32(12, 0, true);
  out.set(sfnt.subarray(o + 32, o + 42), 16);
  out[26] = 1;
  out[27] = view.getUint16(o + 62) & 1;
  ev.setUint32(28, view.getUint16(o + 4), true);
  ev.setUint16(32, view.getUint16(o + 8), true);
  ev.setUint16(34, 0x504c, true);
  for (let i = 0; i < 4; i += 1) ev.setUint32(36 + i * 4, view.getUint32(o + 42 + i * 4), true);
  const version = view.getUint16(o);
  for (let i = 0; i < 2; i += 1) ev.setUint32(52 + i * 4, version >= 1 && os2.length >= 86 ? view.getUint32(o + 78 + i * 4) : 0, true);
  ev.setUint32(60, view.getUint32(head.offset + 8), true);
  let at = 80;
  for (const s of strs) {
    ev.setUint16(at, 0, true);
    ev.setUint16(at + 2, s.length, true);
    out.set(s, at + 4);
    at += 4 + s.length;
  }
  ev.setUint16(at, 0, true);
  ev.setUint16(at + 2, 0, true);
  at += 4;
  out.set(sfnt, at);
  const panose = Array.from(sfnt.subarray(o + 32, o + 42), b => b.toString(16).padStart(2, '0')).join('').toUpperCase();
  return { data: out, family: names[1] || '', style: names[2] || '', panose };
}

/** Embeddable fonts of the brand: [{ typeface, style, panose, pitch, data }] (faces without readable data are skipped). */
async function pxEmbeddedFonts() {
  const out = [];
  const seen = new Set();
  for (const face of PX_FACES || (await pxLoadFaces())) {
    const key = `${face.typeface}|${face.style}`;
    if (!face.data || face.italic || seen.has(key)) continue;
    seen.add(key);
    out.push({ typeface: face.typeface, style: face.style, panose: face.panose, pitch: face.pitch, data: face.data });
  }
  return out;
}
