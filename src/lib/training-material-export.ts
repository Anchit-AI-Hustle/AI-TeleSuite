import JSZip from 'jszip';
import type { GenerateTrainingDeckOutput } from '@/types';

type Brand = { primaryColor?: string; accentColor?: string; displayName?: string };

const EMU = 914400;
const SW = 13.333 * EMU;
const SH = 7.5 * EMU;

function xml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

function color(value: string | undefined, fallback: string): string {
  const raw = (value || fallback).replace('#', '').trim();
  return /^[0-9a-fA-F]{6}$/.test(raw) ? raw.toUpperCase() : fallback;
}

function paragraphs(value: string, fontSize = 1600, fontColor = '243447', bold = false, align = 'l'): string {
  const lines = value.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  return (lines.length ? lines : ['']).map((line) => {
    const bullet = /^[-•*]\s+/.test(line);
    const text = line.replace(/^[-•*]\s+/, '');
    return `<a:p><a:pPr marL="${bullet ? '285750' : '0'}" indent="${bullet ? '-190500' : '0'}" algn="${align}">${bullet ? '<a:buChar char="•"/>' : ''}</a:pPr><a:r><a:rPr lang="en-IN" sz="${fontSize}" dirty="0" ${bold ? 'b="1"' : ''}><a:solidFill><a:srgbClr val="${fontColor}"/></a:solidFill><a:latin typeface="Aptos"/></a:rPr><a:t xml:space="preserve">${xml(text)}</a:t></a:r><a:endParaRPr lang="en-IN" sz="${fontSize}"/></a:p>`;
  }).join('');
}

function shape(id: number, name: string, x: number, y: number, cx: number, cy: number, text: string, options: {
  fill?: string; line?: string; fontSize?: number; fontColor?: string; bold?: boolean; align?: string; vertical?: string;
} = {}): string {
  const fill = options.fill ? `<a:solidFill><a:srgbClr val="${options.fill}"/></a:solidFill>` : '<a:noFill/>';
  const line = options.line ? `<a:ln w="12700"><a:solidFill><a:srgbClr val="${options.line}"/></a:solidFill></a:ln>` : '<a:ln><a:noFill/></a:ln>';
  const content = paragraphs(text, options.fontSize || 1600, options.fontColor || '243447', !!options.bold, options.align || 'l');
  return `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${xml(name)}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="${Math.round(x * EMU)}" y="${Math.round(y * EMU)}"/><a:ext cx="${Math.round(cx * EMU)}" cy="${Math.round(cy * EMU)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom>${fill}${line}</p:spPr><p:txBody><a:bodyPr wrap="square" anchor="${options.vertical || 't'}" lIns="91440" rIns="91440" tIns="45720" bIns="45720"/><a:lstStyle/>${content}</p:txBody></p:sp>`;
}

function rect(id: number, name: string, x: number, y: number, cx: number, cy: number, fill: string): string {
  return `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${xml(name)}"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="${Math.round(x * EMU)}" y="${Math.round(y * EMU)}"/><a:ext cx="${Math.round(cx * EMU)}" cy="${Math.round(cy * EMU)}"/></a:xfrm><a:prstGeom prst="roundRect"><a:avLst/></a:prstGeom><a:solidFill><a:srgbClr val="${fill}"/></a:solidFill><a:ln><a:noFill/></a:ln></p:spPr></p:sp>`;
}

function slideXml(index: number, title: string, content: string, notes: string, primary: string, accent: string, product: string): string {
  const isCover = index === 0;
  let id = 2;
  const shapes: string[] = [];
  if (isCover) {
    shapes.push(rect(id++, 'Cover background', 0, 0, 13.333, 7.5, primary));
    shapes.push(rect(id++, 'Cover accent', 0.75, 0.82, 0.14, 5.85, accent));
    shapes.push(shape(id++, 'Deck title', 1.35, 1.55, 10.9, 1.65, title, {fontSize: 3600, fontColor: 'FFFFFF', bold: true}));
    shapes.push(shape(id++, 'Cover subtitle', 1.38, 3.4, 10.2, 1.3, content, {fontSize: 2000, fontColor: 'EAF4FA'}));
    shapes.push(shape(id++, 'Product footer', 1.38, 6.45, 10.5, 0.45, product, {fontSize: 1200, fontColor: 'FFFFFF'}));
  } else {
    shapes.push(rect(id++, 'Top brand rule', 0, 0, 13.333, 0.12, primary));
    shapes.push(shape(id++, 'Slide title', 0.62, 0.42, 11.9, 0.68, title, {fontSize: 2500, fontColor: primary, bold: true}));
    shapes.push(rect(id++, 'Body card', 0.62, 1.35, 7.05, 5.25, 'F5F8FB'));
    shapes.push(shape(id++, 'Slide content', 0.78, 1.55, 6.72, 4.85, content, {fontSize: 1550, fontColor: '243447'}));
    shapes.push(rect(id++, 'Visual panel', 7.92, 1.35, 4.78, 5.25, 'EAF4F8'));
    shapes.push(shape(id++, 'Visual panel label', 8.12, 1.55, 4.3, 0.45, 'VISUAL DIRECTION & FACILITATOR CUES', {fontSize: 1000, fontColor: primary, bold: true}));
    shapes.push(rect(id++, 'Accent divider', 8.12, 2.08, 0.72, 0.07, accent));
    const note = notes.trim() || 'Use a simple diagram or product screenshot to reinforce this section. Validate all examples against the approved knowledge base.';
    shapes.push(shape(id++, 'Visual and speaker notes', 8.12, 2.3, 4.32, 3.95, note, {fontSize: 1350, fontColor: '34495E'}));
    shapes.push(shape(id++, 'Footer product', 0.66, 6.82, 10.6, 0.32, product, {fontSize: 900, fontColor: '667788'}));
    shapes.push(shape(id++, 'Slide number', 12.0, 6.82, 0.6, 0.32, String(index + 1), {fontSize: 900, fontColor: primary, align: 'r'}));
  }
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>${shapes.join('')}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`;
}

function addPptxPackage(zip: JSZip, material: GenerateTrainingDeckOutput, product: string, brand: Brand) {
  const primary = color(brand.primaryColor, '0F766E');
  const accent = color(brand.accentColor, 'F59E0B');
  const sections = material.sections.length ? material.sections : [{title: 'Content', content: 'No slide content was generated.', notes: ''}];
  const slideItems = [{title: material.deckTitle, content: brand.displayName || product, notes: 'Opening slide.'}, ...sections];
  const slideOverrides = slideItems.map((_, i) => `<Override PartName="/ppt/slides/slide${i+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`).join('');
  const slideRelationships = slideItems.map((_, i) => `<Relationship Id="rId${i+2}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide${i+1}.xml"/>`).join('');
  const slideIds = slideItems.map((_, i) => `<p:sldId id="${256+i}" r:id="rId${i+2}"/>`).join('');

  zip.file('[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/><Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/><Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/><Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>${slideOverrides}</Types>`);
  zip.folder('_rels')!.file('.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/></Relationships>`);
  zip.folder('ppt')!.file('presentation.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:presentation xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>${slideIds}</p:sldIdLst><p:sldSz cx="${Math.round(SW)}" cy="${Math.round(SH)}" type="screen16x9"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>`);
  zip.folder('ppt')!.folder('_rels')!.file('presentation.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="slideMasters/slideMaster1.xml"/>${slideRelationships}</Relationships>`);
  zip.folder('ppt')!.folder('slideMasters')!.file('slideMaster1.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:sldMaster xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr></p:spTree></p:cSld><p:clrMap accent1="${primary}" accent2="${accent}" accent3="5B8DB8" accent4="7C6FA8" accent5="4F9D83" accent6="D69E36" bg1="FFFFFF" bg2="F5F8FB" folHlink="954F72" hlink="0563C1" tx1="243447" tx2="667788"/><p:sldLayoutIdLst><p:sldLayoutId id="1" r:id="rId1"/></p:sldLayoutIdLst><p:txStyles><p:titleStyle/><p:bodyStyle/><p:otherStyle/></p:txStyles></p:sldMaster>`);
  zip.folder('ppt')!.folder('slideMasters')!.folder('_rels')!.file('slideMaster1.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="../theme/theme1.xml"/></Relationships>`);
  zip.folder('ppt')!.folder('slideLayouts')!.file('slideLayout1.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:sldLayout xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" type="blank" preserve="1"><p:cSld name="Blank"><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr></p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`);
  zip.folder('ppt')!.folder('slideLayouts')!.folder('_rels')!.file('slideLayout1.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="../slideMasters/slideMaster1.xml"/></Relationships>`);
  zip.folder('ppt')!.folder('theme')!.file('theme1.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="TeleSuite"><a:themeElements><a:clrScheme name="TeleSuite"><a:dk1><a:srgbClr val="243447"/></a:dk1><a:lt1><a:srgbClr val="FFFFFF"/></a:lt1><a:dk2><a:srgbClr val="34495E"/></a:dk2><a:lt2><a:srgbClr val="F5F8FB"/></a:lt2><a:accent1><a:srgbClr val="${primary}"/></a:accent1><a:accent2><a:srgbClr val="${accent}"/></a:accent2><a:accent3><a:srgbClr val="5B8DB8"/></a:accent3><a:accent4><a:srgbClr val="7C6FA8"/></a:accent4><a:accent5><a:srgbClr val="4F9D83"/></a:accent5><a:accent6><a:srgbClr val="D69E36"/></a:accent6><a:hlink><a:srgbClr val="0563C1"/></a:hlink><a:folHlink><a:srgbClr val="954F72"/></a:folHlink></a:clrScheme><a:fontScheme name="TeleSuite"><a:majorFont><a:latin typeface="Aptos Display"/></a:majorFont><a:minorFont><a:latin typeface="Aptos"/></a:minorFont></a:fontScheme><a:fmtScheme name="TeleSuite"><a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:gradFill rotWithShape="1"><a:gsLst><a:gs pos="0"><a:schemeClr val="phClr"/></a:gs><a:gs pos="100000"><a:schemeClr val="phClr"/></a:gs></a:gsLst><a:lin ang="0" scaled="1"/></a:gradFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:fillStyleLst><a:lnStyleLst><a:ln w="6350" cap="flat" cmpd="sng" algn="ctr"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:prstDash val="solid"/><a:miter lim="800000"/></a:ln><a:ln w="12700" cap="flat" cmpd="sng" algn="ctr"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:prstDash val="solid"/><a:miter lim="800000"/></a:ln><a:ln w="19050" cap="flat" cmpd="sng" algn="ctr"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:prstDash val="solid"/><a:miter lim="800000"/></a:ln></a:lnStyleLst><a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst><a:outerShdw blurRad="63500" dist="38100" dir="5400000" algn="ctr" rotWithShape="0"><a:srgbClr val="000000" alpha="12000"/></a:outerShdw></a:effectLst></a:effectStyle><a:effectStyle><a:effectLst><a:outerShdw blurRad="127000" dist="63500" dir="5400000" algn="ctr" rotWithShape="0"><a:srgbClr val="000000" alpha="18000"/></a:outerShdw></a:effectLst></a:effectStyle></a:effectStyleLst><a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"><a:lumMod val="95000"/><a:lumOff val="5000"/></a:schemeClr></a:solidFill><a:solidFill><a:schemeClr val="phClr"><a:lumMod val="90000"/><a:lumOff val="10000"/></a:schemeClr></a:solidFill></a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>`);
  const slides = zip.folder('ppt')!.folder('slides')!;
  const rels = slides.folder('_rels')!;
  slideItems.forEach((item, index) => {
    slides.file(`slide${index+1}.xml`, slideXml(index, item.title, item.content, item.notes || '', primary, accent, product));
    rels.file(`slide${index+1}.xml.rels`, `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/></Relationships>`);
  });
}

function addDocxPackage(zip: JSZip, material: GenerateTrainingDeckOutput, product: string) {
  const content = [
    `<w:p><w:pPr><w:pStyle w:val="Title"/></w:pPr><w:r><w:t>${xml(material.deckTitle)}</w:t></w:r></w:p>`,
    `<w:p><w:r><w:t>${xml(product)}</w:t></w:r></w:p>`,
    ...material.sections.flatMap((section) => [
      `<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>${xml(section.title)}</w:t></w:r></w:p>`,
      ...section.content.split(/\r?\n/).filter(Boolean).map((line) => `<w:p><w:r><w:t xml:space="preserve">${xml(line)}</w:t></w:r></w:p>`),
      ...(section.notes ? [`<w:p><w:pPr><w:pStyle w:val="Subtitle"/></w:pPr><w:r><w:t>${xml('Presenter notes: ' + section.notes)}</w:t></w:r></w:p>`] : []),
    ]),
  ].join('');
  zip.file('[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>`);
  zip.folder('_rels')!.file('.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`);
  zip.folder('word')!.file('document.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${content}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`);
  zip.folder('word')!.file('styles.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:rPr><w:rFonts w:ascii="Aptos" w:hAnsi="Aptos"/><w:sz w:val="22"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:rPr><w:b/><w:sz w:val="36"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:rPr><w:b/><w:sz w:val="28"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Subtitle"><w:name w:val="Subtitle"/><w:basedOn w:val="Normal"/><w:rPr><w:i/><w:color w:val="667788"/><w:sz w:val="20"/></w:rPr></w:style></w:styles>`);
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

export async function exportTrainingPowerPoint(material: GenerateTrainingDeckOutput, product: string, filename: string, brand: Brand = {}) {
  const zip = new JSZip();
  addPptxPackage(zip, material, product, brand);
  const blob = await zip.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' });
  downloadBlob(blob, filename.endsWith('.pptx') ? filename : `${filename}.pptx`);
}

export async function exportTrainingWordDocument(material: GenerateTrainingDeckOutput, product: string, filename: string) {
  const zip = new JSZip();
  addDocxPackage(zip, material, product);
  const blob = await zip.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
  downloadBlob(blob, filename.endsWith('.docx') ? filename : `${filename}.docx`);
}

export async function exportTrainingPdf(material: GenerateTrainingDeckOutput, product: string, filename: string, brand: Brand = {}) {
  const { jsPDF } = await import('jspdf');
  const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const primary = color(brand.primaryColor, '0F766E');
  const accent = color(brand.accentColor, 'F59E0B');
  const primaryRgb = [parseInt(primary.slice(0,2),16), parseInt(primary.slice(2,4),16), parseInt(primary.slice(4,6),16)] as [number,number,number];
  const accentRgb = [parseInt(accent.slice(0,2),16), parseInt(accent.slice(2,4),16), parseInt(accent.slice(4,6),16)] as [number,number,number];
  const pages = [{title: material.deckTitle, content: brand.displayName || product, notes: 'Training material'}, ...material.sections];
  pages.forEach((section, index) => {
    if (index > 0) pdf.addPage('a4', 'landscape');
    const width = pdf.internal.pageSize.getWidth();
    const height = pdf.internal.pageSize.getHeight();
    if (index === 0) {
      pdf.setFillColor(...primaryRgb); pdf.rect(0,0,width,height,'F');
      pdf.setFillColor(...accentRgb); pdf.rect(16,20,3,height-40,'F');
      pdf.setTextColor(255,255,255); pdf.setFont('helvetica','bold'); pdf.setFontSize(28);
      pdf.text(pdf.splitTextToSize(section.title, width-52), 28, 68);
      pdf.setFont('helvetica','normal'); pdf.setFontSize(16);
      pdf.text(pdf.splitTextToSize(section.content, width-56), 28, 112);
      pdf.setFontSize(10); pdf.text(product, 28, height-18);
    } else {
      pdf.setFillColor(...primaryRgb); pdf.rect(0,0,width,4,'F');
      pdf.setTextColor(...primaryRgb); pdf.setFont('helvetica','bold'); pdf.setFontSize(20);
      pdf.text(pdf.splitTextToSize(section.title, width-30), 16, 20);
      pdf.setFillColor(245,248,251); pdf.roundedRect(16,30,168,height-48,3,3,'F');
      pdf.setTextColor(36,52,71); pdf.setFont('helvetica','normal'); pdf.setFontSize(12);
      const body = pdf.splitTextToSize(section.content, 156);
      pdf.text(body, 22, 40, {maxWidth:156});
      pdf.setFillColor(234,244,248); pdf.roundedRect(190,30,width-206,height-48,3,3,'F');
      pdf.setTextColor(...primaryRgb); pdf.setFont('helvetica','bold'); pdf.setFontSize(9);
      pdf.text('VISUAL DIRECTION & PRESENTER CUES', 196, 40);
      pdf.setDrawColor(...accentRgb); pdf.line(196,44,220,44);
      pdf.setTextColor(52,73,94); pdf.setFont('helvetica','normal'); pdf.setFontSize(10);
      pdf.text(pdf.splitTextToSize(section.notes || 'Use a simple diagram, workflow, or product screenshot to reinforce this section.', width-218), 196, 52);
      pdf.setTextColor(102,119,136); pdf.setFontSize(8); pdf.text(product, 16, height-9); pdf.text(String(index+1), width-18, height-9);
    }
  });
  pdf.save(filename.endsWith('.pdf') ? filename : `${filename}.pdf`);
}
