"""게임에 실제로 나오는 글자만 남겨 글꼴을 줄이고 CSS 안에 넣는다. 실행 중 외부 글꼴 요청은 0건이다.
필요: pip install fonttools brotli"""
import base64, glob, io, json, os, re, sys
from fontTools import subset
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')

def text_of(patterns):
    out = set()
    for p in patterns:
        for f in glob.glob(os.path.join(ROOT, p), recursive=True):
            out |= set(open(f, encoding='utf-8').read())
    return out

hangul = lambda s: {c for c in s if '\uac00' <= c <= '\ud7a3' or c in '·…“”‘’「」『』×−–—→％′'}
everything = hangul(text_of(['src/**/*.ts', 'src/**/*.tsx', 'data/*.json']))
# 회사 이름에 흔히 쓰는 글자를 조금 더 넣는다
everything |= set('가나다라마바사아자차카타파하랩컴퍼니주식회사스튜디오테크소프트웨어연구소온빛새길바름늘봄한결다움씨앤비케이엘엠에프')
latin = {chr(i) for i in range(0x20, 0x7f)}

GALMURI = os.path.join(ROOT, 'node_modules', 'galmuri', 'dist')
# 회사 이름은 무엇이든 적을 수 있으므로 본문 글꼴에는 자주 쓰는 한글 2,350자를 모두 넣는다.
ksx = {bytes([a, b]).decode('euc-kr') for a in range(0xb0, 0xc9) for b in range(0xa1, 0xff)}
# 제목·숫자판은 11칸 굵은 도트, 본문·단추는 14칸 도트, 작은 설명은 11칸 보통 도트를 쓴다.
FACES = [
    ('RW Pixel', 700, os.path.join(GALMURI, 'Galmuri11-Bold.woff2'), everything),
    ('RW Dot', 400, os.path.join(GALMURI, 'Galmuri14.woff2'), everything | ksx),
    ('RW Mini', 400, os.path.join(GALMURI, 'Galmuri11.woff2'), everything),
]

# 굵은 글꼴의 '통'은 가운데 획이 윗획에 붙어 '동'으로 읽힌다. 한 칸 위에서 시작해 획 사이를 띄운다.
TIEUT = ['.#########.', '.##........', '.########..', '.##........', '.#########.']
REDRAW = {
    '통': [*TIEUT, '.....##....', '###########', '...........', '..#######..', '.##.....##.', '.#########.', '..#######..'],
    '특': [*TIEUT, '...........', '###########', '...........', '.#########.', '.#########.', '........##.', '........##.'],
    '툼': [*TIEUT, '...........', '###########', '.....##....', '.#########.', '.##.....##.', '.#########.', '.#########.'],
    '틈': [*TIEUT, '...........', '###########', '...........', '.#########.', '.##.....##.', '.#########.', '.#########.'],
}
def redraw(font):
    cmap = font.getBestCmap()
    for ch, rows in REDRAW.items():
        if ord(ch) not in cmap:
            continue
        pen = TTGlyphPen(None)
        for r, row in enumerate(rows):
            for m in re.finditer('#+', row):
                x0, x1, top, bot = m.start() * 100, m.end() * 100, 1200 - r * 100, 1200 - (r + 1) * 100
                below = r + 1 < len(rows) and '#' in rows[r + 1][m.start():m.end()]
                bot -= 3 if below else 0  # 아랫줄과 살짝 겹쳐 배율이 어중간해도 틈이 보이지 않게
                for i, pt in enumerate([(x0, bot), (x0, top), (x1, top), (x1, bot)]):
                    (pen.moveTo if i == 0 else pen.lineTo)(pt)
                pen.closePath()
        font['glyf'][cmap[ord(ch)]] = pen.glyph()

def cut(path, chars, family, weight):
    font = TTFont(path, recalcTimestamp=False)  # 같은 글자면 같은 파일이 나오게 한다
    for t in font['cmap'].tables:  # 빼기 기호가 없는 글꼴이라 줄표를 대신 쓴다
        if t.isUnicode() and 0x2212 not in t.cmap:
            t.cmap[0x2212] = t.cmap.get(0x2013) or t.cmap[0x2D]
    have = set(font.getBestCmap())
    want = {ord(c) for c in chars} & have
    if not want:
        return b'', set()
    o = subset.Options()
    o.flavor, o.layout_features, o.hinting, o.desubroutinize = 'woff2', ['kern'], False, True
    s = subset.Subsetter(o)
    s.populate(unicodes=want)
    s.subset(font)
    if family == 'RW Pixel':
        redraw(font)
    # 고친 글꼴이므로 원래 이름을 쓰지 않는다 (SIL OFL의 예약 이름 조항). 저작권 줄은 그대로 둔다.
    name = font['name']
    for r in list(name.names):
        if r.nameID in (1, 3, 4, 6, 16, 17, 18, 21, 22) or r.nameID > 255:
            name.removeNames(nameID=r.nameID)
    for i, v in ((1, family), (3, f'{family} {weight} subset'), (4, f'{family} {weight}'), (6, f"{family.replace(' ', '')}-{weight}"), (13, 'SIL Open Font License 1.1, modified subset'), (14, 'https://openfontlicense.org')):
        name.setName(v, i, 3, 1, 0x409)
    out = io.BytesIO()
    font.flavor = o.flavor
    font.save(out, reorderTables=False)
    return out.getvalue(), want

css, total, missing = ['/* scripts/subset-fonts.py가 만든 파일입니다. 직접 고치지 마세요. SIL OFL 1.1 */'], 0, {}
for family, weight, path, chars in FACES:
    pool = latin | chars | set('−×÷·…“”‘’「」『』％→←↑↓○●△▲▽▼□■◇◆★☆♥♪＋－℃')
    data, got = cut(path, pool, family, weight)
    total += len(data)
    css.append(f"@font-face{{font-family:'{family}';font-weight:{weight};font-style:normal;font-display:swap;src:url(data:font/woff2;base64,{base64.b64encode(data).decode()}) format('woff2')}}")
    print(f'{family} {weight}: {len(got)}자 {len(data) / 1024:.0f}KB')
    miss = {ord(c) for c in chars} - got
    if miss:
        missing[f'{family} {weight}'] = ''.join(chr(c) for c in sorted(miss))
open(os.path.join(ROOT, 'src/ui/fonts.css'), 'w', encoding='utf-8', newline='\n').write('\n'.join(css) + '\n')
print(f'합계 {total / 1024:.0f}KB, 글꼴에 없는 글자: {json.dumps(missing, ensure_ascii=False)}')
