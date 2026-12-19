/* eslint-disable no-console -- 터미널에 결과를 보여주는 스크립트 */
// 번역 파일과 하드코딩된 한글을 확인한다. 실행: pnpm check:i18n
// 1) locales/<언어>/<namespace>.json의 키 구성과 {{변수}}가 한국어(원문)와 같은지
// 2) 화면 코드에 번역 파일을 거치지 않은 한글이 남았는지 (주석, console, 웹 SEO <Head>, i18n-ignore 표시 줄은 제외)
// 서버로 보내거나 서버 값과 비교하는 한글처럼 일부러 남기는 줄은 같은 줄에 `i18n-ignore` 주석을 달거나
// `i18n-ignore-start` ~ `i18n-ignore-end` 주석으로 감싼다
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const projectRoot = new URL('..', import.meta.url).pathname;
const localesDirectory = join(projectRoot, 'locales');
const sourceLanguage = 'ko';
const targetLanguages = ['en', 'ja', 'zh', 'vi'];
const scannedDirectories = ['app', 'components', 'lib', 'hooks', 'context', 'api'];
const hangulPattern = /[\uAC00-\uD7A3]/;

// 파일 전체를 한국어로 두는 곳과 그 이유
const allowedFiles = {
  // 웹 정적 HTML 뼈대(검색 색인용 메타 태그)
  'app/+html.tsx': '웹 SEO 메타 태그',
};

function flattenKeys(value, prefix = '') {
  if (value === null || typeof value !== 'object') return [[prefix, value]];
  return Object.entries(value).flatMap(([key, child]) =>
    flattenKeys(child, prefix ? `${prefix}.${key}` : key)
  );
}

function readLocale(language, namespaceFile) {
  return Object.fromEntries(
    flattenKeys(JSON.parse(readFileSync(join(localesDirectory, language, namespaceFile), 'utf8')))
  );
}

function interpolationNames(text) {
  return [...String(text).matchAll(/\{\{\s*([\w.]+)\s*\}\}/g)].map((match) => match[1]).sort();
}

function checkLocaleKeys() {
  const namespaceFiles = readdirSync(join(localesDirectory, sourceLanguage)).filter((file) =>
    file.endsWith('.json')
  );
  return namespaceFiles.flatMap((namespaceFile) => {
    const sourceEntries = readLocale(sourceLanguage, namespaceFile);
    const sourceKeys = Object.keys(sourceEntries);
    // Hermes에는 Intl.PluralRules가 없어 i18next가 모든 언어에 one/other 규칙을 쓴다. 그래서 둘 다 있어야 한다
    const pluralProblems = sourceKeys
      .filter((key) => key.endsWith('_one') && !(key.replace(/_one$/, '_other') in sourceEntries))
      .map((key) => `${sourceLanguage}/${namespaceFile}: ${key} 에 짝이 되는 _other 키가 없음`);
    const languageProblems = targetLanguages.flatMap((language) => {
      const targetEntries = readLocale(language, namespaceFile);
      const missing = sourceKeys
        .filter((key) => !(key in targetEntries))
        .map((key) => `${language}/${namespaceFile}: 키 없음 ${key}`);
      const extra = Object.keys(targetEntries)
        .filter((key) => !(key in sourceEntries))
        .map((key) => `${language}/${namespaceFile}: 한국어에 없는 키 ${key}`);
      const variableMismatch = sourceKeys
        .filter((key) => key in targetEntries)
        .filter(
          (key) =>
            interpolationNames(sourceEntries[key]).join() !==
            interpolationNames(targetEntries[key]).join()
        )
        .map((key) => `${language}/${namespaceFile}: {{변수}}가 한국어와 다름 ${key}`);
      const emptyValues = Object.entries(targetEntries)
        .filter(([, text]) => text === '')
        .map(([key]) => `${language}/${namespaceFile}: 빈 번역 ${key}`);
      return [...missing, ...extra, ...variableMismatch, ...emptyValues];
    });
    return [...pluralProblems, ...languageProblems];
  });
}

function listSourceFiles(directory) {
  return readdirSync(directory).flatMap((entry) => {
    const path = join(directory, entry);
    if (statSync(path).isDirectory()) return listSourceFiles(path);
    return /\.(ts|tsx)$/.test(entry) && !entry.endsWith('.d.ts') ? [path] : [];
  });
}

// 주석을 공백으로 지운 코드를 돌려준다 (줄 번호를 지키려고 줄바꿈은 남긴다)
// ponytail: 간이 토크나이저라 JSX 글자 속 작은따옴표(it's)는 문자열 시작으로 착각할 수 있다. 오탐이 나오면 그 줄에 i18n-ignore를 단다
function stripComments(source) {
  const nextStateByOpener = { "'": 'single', '"': 'double', '`': 'template' };
  const closerByState = { single: "'", double: '"', template: '`' };
  // 이 글자 뒤의 /는 나눗셈이 아니라 정규식 시작이다
  const regexPrecedingCharacters = new Set(['(', ',', '=', ':', '[', '!', '&', '|', '?', '{', ';']);
  const characters = [...source];
  let state = 'code';
  let lastCodeCharacter = ';';
  return characters
    .map((character, index) => {
      const next = characters[index + 1];
      const previous = characters[index - 1];
      if (state === 'regex' || state === 'regex-class') {
        if (character === '\\') {
          characters[index + 1] = ' ';
          return ' ';
        }
        if (character === '[') state = 'regex-class';
        if (state === 'regex-class' && character === ']') state = 'regex';
        else if (state === 'regex' && character === '/') state = 'code';
        return character;
      }
      if (state === 'line-comment') {
        if (character === '\n') state = 'code';
        return character === '\n' ? character : ' ';
      }
      if (state === 'block-comment') {
        if (previous === '*' && character === '/' && index > 1) state = 'code';
        return character === '\n' ? character : ' ';
      }
      if (state in closerByState) {
        if (character === '\\') {
          characters[index + 1] = next === '\n' ? '\n' : ' ';
          return ' ';
        }
        if (character === closerByState[state]) state = 'code';
        return character;
      }
      if (character === '/' && next === '/') {
        state = 'line-comment';
        return ' ';
      }
      if (character === '/' && next === '*') {
        state = 'block-comment';
        characters[index + 1] = ' ';
        return ' ';
      }
      if (character === '/' && regexPrecedingCharacters.has(lastCodeCharacter)) {
        state = 'regex';
        return character;
      }
      if (character in nextStateByOpener) state = nextStateByOpener[character];
      if (!/\s/.test(character)) lastCodeCharacter = character;
      return character;
    })
    .join('');
}

function findHardcodedHangul(filePath) {
  const relativePath = relative(projectRoot, filePath);
  if (relativePath in allowedFiles) return [];
  const originalLines = readFileSync(filePath, 'utf8').split('\n');
  const strippedLines = stripComments(originalLines.join('\n')).split('\n');
  let ignoring = false;
  let insideHead = false;
  return strippedLines.flatMap((strippedLine, lineIndex) => {
    const originalLine = originalLines[lineIndex];
    if (originalLine.includes('i18n-ignore-start')) ignoring = true;
    if (originalLine.includes('i18n-ignore-end')) ignoring = false;
    // 웹 SEO 제목·설명은 한국어 검색 색인을 위해 한국어로 둔다
    if (/<Head>/.test(strippedLine)) insideHead = true;
    const wasInsideHead = insideHead;
    if (/<\/Head>/.test(strippedLine)) insideHead = false;
    const skipped =
      ignoring ||
      wasInsideHead ||
      originalLine.includes('i18n-ignore') ||
      /console\.\w+\(/.test(strippedLine) ||
      !hangulPattern.test(strippedLine);
    return skipped ? [] : [`${relativePath}:${lineIndex + 1}: ${originalLine.trim()}`];
  });
}

const keyProblems = checkLocaleKeys();
const hangulLines = scannedDirectories
  .flatMap((directory) => listSourceFiles(join(projectRoot, directory)))
  .flatMap(findHardcodedHangul);

if (keyProblems.length > 0) {
  console.error(`번역 키 문제 ${keyProblems.length}건:\n${keyProblems.join('\n')}\n`);
}
if (hangulLines.length > 0) {
  console.error(
    `번역 파일을 거치지 않은 한글 ${hangulLines.length}줄 (일부러 남기는 줄은 i18n-ignore 주석을 단다):\n${hangulLines.join('\n')}\n`
  );
}
// process.exit는 파이프로 넘기는 긴 출력을 자를 수 있어 exitCode만 정한다
if (keyProblems.length > 0 || hangulLines.length > 0) process.exitCode = 1;
else console.log('i18n 확인 통과: 모든 언어의 키가 한국어와 같고 하드코딩된 한글이 없습니다.');
