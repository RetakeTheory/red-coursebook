import {button, el, openPanel} from './ui.mjs';
import {kinds} from './model.mjs';
import {blankPattern} from './icons.mjs';

const encoder = new TextEncoder();
const scopes = {all: '错题本', stars: '星标题', mistakes: '答错的题'};
const types = {md: 'text/markdown', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'};

// Both formats use the bank's printed order so its letters still match the answer key.
export function bookSections(bank, groups, scope) {
  const questions = new Map(bank.questions.map(q => [q.id, q]));
  const chapters = new Map((bank.chapters || []).map(c => [c.id, c.label]));
  const sections = [];
  const used = new Set();
  for (const key of ['stars', 'mistakes']) {
    if (scope !== 'all' && scope !== key) continue;
    const items = [];
    for (const id of groups[key]) {
      const q = questions.get(id);
      if (!q || used.has(id)) continue;
      used.add(id);
      const source = q.sourceKind && q.sourceKind !== q.kind ? '（原' + kinds[q.sourceKind] + '区）' : '';
      const label = [chapters.get(q.chapter), kinds[q.kind], '第 ' + q.number + ' 题' + source].filter(Boolean).join(' ');
      items.push({
        stem: '【' + label + '】' + q.stem.replace(blankPattern(), '______'),
        options: q.options.map(o => o.key + '．' + o.text),
        answer: '正确答案　' + [...q.answer].join('、')
      });
    }
    if (items.length) sections.push({heading: scopes[key] + '（' + items.length + ' 题）', items});
  }
  return {title: scopes[scope], course: bank.course + '　' + bank.term, sections};
}

function markdown(book) {
  const escape = s => s.replace(/([\\`*_{}\[\]<>#|])/g, '\\$1').replace(/\r?\n/g, '  \n');
  const lines = ['# ' + book.title, '', escape(book.course), ''];
  for (const {heading, items} of book.sections) {
    lines.push('## ' + heading, '');
    for (const {stem, options, answer} of items) {
      lines.push('**' + escape(stem) + '**', '', ...options.map(o => '- ' + escape(o)), '', '**' + answer + '**', '');
    }
  }
  return encoder.encode(lines.join('\n'));
}

// A DOCX is an OPC package. Use ZIP's store method to keep the app entirely offline,
// including on WebViews without CompressionStream.
function crc32(bytes) {
  let crc = -1;
  for (const byte of bytes) {
    crc ^= byte;
    for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  return ~crc >>> 0;
}

function zip(files) {
  const entries = Object.entries(files).map(([name, xml]) => ({name: encoder.encode(name), data: encoder.encode(xml)}));
  const size = entries.reduce((n, {name, data}) => n + 76 + name.length * 2 + data.length, 22);
  const bytes = new Uint8Array(size), view = new DataView(bytes.buffer);
  let pos = 0;
  const u16 = value => { view.setUint16(pos, value, true); pos += 2; };
  const u32 = value => { view.setUint32(pos, value, true); pos += 4; };
  const write = data => { bytes.set(data, pos); pos += data.length; };
  function header({name, data, crc}) {
    u16(20); u16(0); u16(0); u16(0); u16(33); // ZIP 2.0, stored, 1980-01-01
    u32(crc); u32(data.length); u32(data.length); u16(name.length); u16(0);
  }
  for (const entry of entries) {
    entry.offset = pos;
    entry.crc = crc32(entry.data);
    u32(0x04034b50); header(entry); write(entry.name); write(entry.data);
  }
  const directory = pos;
  for (const entry of entries) {
    u32(0x02014b50); u16(20); header(entry);
    u16(0); u16(0); u16(0); u32(0); u32(entry.offset); write(entry.name);
  }
  const length = pos - directory;
  u32(0x06054b50); u16(0); u16(0); u16(entries.length); u16(entries.length);
  u32(length); u32(directory); u16(0);
  return bytes;
}

function docx(book) {
  const ns = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const rel = (type, target) => '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/' +
    type + '" Target="' + target + '"/></Relationships>';
  const styles = '<w:styles xmlns:w="' + ns + '">' +
    '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/>' +
    '<w:pPr><w:spacing w:after="120" w:line="264" w:lineRule="auto"/></w:pPr>' +
    '<w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:eastAsia="宋体"/><w:sz w:val="24"/></w:rPr></w:style>' +
    ['Title', 'Heading1', 'Question', 'Answer'].map((name, i) =>
      '<w:style w:type="paragraph" w:styleId="' + name + '"><w:name w:val="' + (i === 1 ? 'heading 1' : name) + '"/>' +
      '<w:basedOn w:val="Normal"/><w:pPr><w:spacing w:before="' + [0, 240, 160, 0][i] + '"/>' +
      (i === 1 ? '<w:outlineLvl w:val="0"/>' : '') + '</w:pPr><w:rPr><w:b/><w:sz w:val="' +
      [36, 30, 24, 24][i] + '"/></w:rPr></w:style>').join('') + '</w:styles>';
  function paragraph(text, style = 'Normal') {
    const xml = text.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '').replace(/&/g, '&amp;')
      .replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\r?\n/g, '</w:t><w:br/><w:t xml:space="preserve">');
    return '<w:p><w:pPr><w:pStyle w:val="' + style + '"/>' + (style === 'Answer' ? '' : '<w:keepNext/>') +
      '<w:keepLines/></w:pPr><w:r><w:t xml:space="preserve">' + xml + '</w:t></w:r></w:p>';
  }
  const body = [paragraph(book.title, 'Title'), paragraph(book.course)];
  for (const {heading, items} of book.sections) {
    body.push(paragraph(heading, 'Heading1'));
    for (const {stem, options, answer} of items) {
      body.push(paragraph(stem, 'Question'), ...options.map(o => paragraph(o)), paragraph(answer, 'Answer'));
    }
  }
  return zip({
    '[Content_Types].xml': '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
      '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>',
    '_rels/.rels': rel('officeDocument', 'word/document.xml'),
    'word/_rels/document.xml.rels': rel('styles', 'styles.xml'),
    'word/styles.xml': styles,
    'word/document.xml': '<w:document xmlns:w="' + ns + '"><w:body>' + body.join('') +
      '<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:bottom="1440" w:left="1440" w:right="1440" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr></w:body></w:document>'
  });
}

export function bookBytes(book, format) {
  return format === 'docx' ? docx(book) : markdown(book);
}

async function saveBook(bytes, filename, format, native) {
  if (native) {
    const path = await Neutralino.os.showSaveDialog('导出错题本', {
      defaultPath: filename, filters: [{name: format === 'docx' ? 'Word' : 'Markdown', extensions: [format]}]
    });
    if (!path) return false;
    await Neutralino.filesystem.writeBinaryFile(path, bytes.buffer);
  } else if (window.CoursebookExport) {
    const chunks = [];
    for (let i = 0; i < bytes.length; i += 8192) chunks.push(String.fromCharCode(...bytes.subarray(i, i + 8192)));
    window.CoursebookExport.save(filename, format, btoa(chunks.join('')));
  } else {
    const link = el('a');
    link.download = filename;
    link.href = URL.createObjectURL(new Blob([bytes], {type: types[format]}));
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  }
  return true;
}

export function openExport(bank, groups, native) {
  openPanel('导出错题本', dialog => {
    const select = el('select');
    select.setAttribute('aria-label', '导出范围');
    for (const [key, name] of Object.entries(scopes)) {
      const count = key === 'all' ? groups.stars.length + groups.mistakes.length : groups[key].length;
      const option = el('option', '', (key === 'all' ? '全部' : name) + '（' + count + ' 题）');
      option.value = key;
      option.disabled = !count;
      select.append(option);
    }
    const actions = el('div', 'action-group export-actions'), error = el('div', 'export-error');
    error.setAttribute('role', 'alert');
    for (const [format, label] of [['docx', 'Word (.docx)'], ['md', 'Markdown (.md)']]) {
      const choice = button(label, 'download', null, format === 'docx' ? 'primary' : 'ghost');
      choice.onclick = async () => {
        for (const b of actions.children) b.disabled = true;
        try {
          const book = bookSections(bank, groups, select.value);
          const filename = bank.course + '-' + book.title + '.' + format;
          if (await saveBook(bookBytes(book, format), filename, format, native)) dialog.close();
        } catch {
          error.textContent = '没能保存，再试一次吧。';
        } finally {
          for (const b of actions.children) b.disabled = false;
        }
      };
      actions.append(choice);
    }
    dialog.append(select, actions, error);
  });
}
