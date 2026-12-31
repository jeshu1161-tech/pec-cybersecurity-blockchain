const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const PUBLIC_DIR = path.join(__dirname, '..', 'public');

function minifyCss(css) {
  return css
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\s+/g, ' ')
    .replace(/\s*([{:;,}])\s*/g, '$1')
    .replace(/;}/g, '}')
    .trim();
}

// Safe line-oriented JS minifier: strips full-line & block comments outside strings/templates and collapses blank lines
function minifyJsSafe(code) {
  let out = '';
  let i = 0;
  const len = code.length;
  let state = 'code'; // code | single | double | template | linecomment | blockcomment

  while (i < len) {
    const ch = code[i];
    const next = code[i + 1];

    if (state === 'code') {
      if (ch === '/' && next === '/') {
        // Avoid stripping URLs inside regex or strings; only strip // if preceded by whitespace/start/semicolon/brace
        const prev = i > 0 ? code[i - 1] : '\n';
        if (prev === '\n' || prev === ' ' || prev === '\t' || prev === ';') {
          state = 'linecomment';
          i += 2;
          continue;
        }
      }
      if (ch === '/' && next === '*') {
        state = 'blockcomment';
        i += 2;
        continue;
      }
      if (ch === "'") state = 'single';
      else if (ch === '"') state = 'double';
      else if (ch === '`') state = 'template';
      out += ch;
    } else if (state === 'linecomment') {
      if (ch === '\n') {
        state = 'code';
        out += '\n';
      }
    } else if (state === 'blockcomment') {
      if (ch === '*' && next === '/') {
        state = 'code';
        i += 2;
        continue;
      }
    } else if (state === 'single') {
      out += ch;
      if (ch === '\\') {
        out += next || '';
        i += 2;
        continue;
      }
      if (ch === "'") state = 'code';
    } else if (state === 'double') {
      out += ch;
      if (ch === '\\') {
        out += next || '';
        i += 2;
        continue;
      }
      if (ch === '"') state = 'code';
    } else if (state === 'template') {
      out += ch;
      if (ch === '\\') {
        out += next || '';
        i += 2;
        continue;
      }
      if (ch === '`') state = 'code';
    }
    i++;
  }

  return out
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .join('\n');
}

const cssSrc = fs.readFileSync(path.join(PUBLIC_DIR, 'styles.css'), 'utf8');
const cssMin = minifyCss(cssSrc);
fs.writeFileSync(path.join(PUBLIC_DIR, 'styles.min.css'), cssMin, 'utf8');
console.log(`styles.css: ${cssSrc.length} -> styles.min.css: ${cssMin.length} bytes`);

for (const jsFile of ['script.js', 'portal.js']) {
  const src = fs.readFileSync(path.join(PUBLIC_DIR, jsFile), 'utf8');
  const min = minifyJsSafe(src);
  const outName = jsFile.replace('.js', '.min.js');
  const outPath = path.join(PUBLIC_DIR, outName);
  fs.writeFileSync(outPath, min, 'utf8');
  execFileSync(process.execPath, ['--check', outPath]);
  console.log(`${jsFile}: ${src.length} -> ${outName}: ${min.length} bytes (syntax OK)`);
}
