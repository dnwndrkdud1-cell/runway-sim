# 가져다 쓴 것과 사용 조건

`node scripts/licences.mjs`가 package-lock.json에서 만든 목록이다. 이름과 판은 잠금 파일과 같다.

## 게임 파일(dist/index.html)에 들어 있는 것

| 이름 | 판 | 사용 조건 | 쓰임 |
|---|---|---|---|
| preact | 11.3.0 | MIT | 화면 |
| galmuri | 2.40.3 | OFL-1.1 | 도트 글꼴 세 가지. 쓰는 글자만 남기고 RW Pixel, RW Dot, RW Mini로 이름을 바꿈 |

이력서, 사건, 거래처 이름, 인물과 배경 그림, 창틀, 제목 글자, 효과음과 배경음악은 모두 이 게임을 위해 새로 만들었다. 그림은 코드가 점을 찍어 그리고 소리는 기기 안에서 만든다. 사진, 회사 로고, 소리 파일, 외부 이미지는 없다. "RUNWAY"는 상표를 확인하기 전의 가칭이다.
공개 통계는 `data/evidence.v1.json`에 출처와 함께 짧은 사실로만 적었고 원문을 옮기지 않았다.

## 만들고 시험할 때만 쓴 것 (게임 파일에는 없음)

| 이름 | 판 | 사용 조건 | 쓰임 |
|---|---|---|---|
| @playwright/test | 1.66.1 | Apache-2.0 | 브라우저 시험 |
| @types/node | 26.6.12 | MIT | 타입 정의 |
| @types/react | 19.3.4 | MIT | 타입 정의 |
| @types/react-dom | 19.3.0 | MIT | 타입 정의 |
| axe-core | 4.14.1 | MPL-2.0 | 접근성 자동 점검 |
| tsx | 4.23.16 | MIT | 스크립트 실행 |
| typescript | 7.1.2 | Apache-2.0 | 타입 검사 |
| vite | 8.4.6 | MIT | 빌드 |
| vite-plugin-singlefile | 2.3.4 | MIT | 한 파일로 묶기 |
| vitest | 5.1.2 | MIT | 단위 시험 |

간접으로 딸려 온 것까지 모두 48개: MIT 37개, Apache-2.0 6개, MPL-2.0 2개, OFL-1.1 1개, ISC 1개, BSD-3-Clause 1개. 전체 목록과 해시는 package-lock.json에 있다.
글꼴 자르기에는 Python fonttools(MIT)와 brotli(MIT)를 썼다.

## 사용 조건 원문

### Preact (MIT)

```text
The MIT License (MIT)

Copyright (c) 2015-present Jason Miller

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

### Galmuri (SIL OFL 1.1)

```text
Copyright (c) 2019–2025 Lee Minseo (quiple@quiple.dev)

This font software is licensed under the SIL Open Font License, Version 1.1.
This license is copied below, and is also available with a FAQ at:
https://openfontlicense.org


-----------------------------------------------------------
SIL OPEN FONT LICENSE Version 1.1 - 26 February 2007
-----------------------------------------------------------

PREAMBLE
The goals of the Open Font License (OFL) are to stimulate worldwide
development of collaborative font projects, to support the font creation
efforts of academic and linguistic communities, and to provide a free and
open framework in which fonts may be shared and improved in partnership
with others.

The OFL allows the licensed fonts to be used, studied, modified and
redistributed freely as long as they are not sold by themselves. The
fonts, including any derivative works, can be bundled, embedded,
redistributed and/or sold with any software provided that any reserved
names are not used by derivative works. The fonts and derivatives,
however, cannot be released under any other type of license. The
requirement for fonts to remain under this license does not apply
to any document created using the fonts or their derivatives.

DEFINITIONS
"Font Software" refers to the set of files released by the Copyright
Holder(s) under this license and clearly marked as such. This may
include source files, build scripts and documentation.

"Reserved Font Name" refers to any names specified as such after the
copyright statement(s).

"Original Version" refers to the collection of Font Software components as
distributed by the Copyright Holder(s).

"Modified Version" refers to any derivative made by adding to, deleting,
or substituting -- in part or in whole -- any of the components of the
Original Version, by changing formats or by porting the Font Software to a
new environment.

"Author" refers to any designer, engineer, programmer, technical
writer or other person who contributed to the Font Software.

PERMISSION & CONDITIONS
Permission is hereby granted, free of charge, to any person obtaining
a copy of the Font Software, to use, study, copy, merge, embed, modify,
redistribute, and sell modified and unmodified copies of the Font
Software, subject to the following conditions:

1) Neither the Font Software nor any of its individual components,
in Original or Modified Versions, may be sold by itself.

2) Original or Modified Versions of the Font Software may be bundled,
redistributed and/or sold with any software, provided that each copy
contains the above copyright notice and this license. These can be
included either as stand-alone text files, human-readable headers or
in the appropriate machine-readable metadata fields within text or
binary files as long as those fields can be easily viewed by the user.

3) No Modified Version of the Font Software may use the Reserved Font
Name(s) unless explicit written permission is granted by the corresponding
Copyright Holder. This restriction only applies to the primary font name as
presented to the users.

4) The name(s) of the Copyright Holder(s) or the Author(s) of the Font
Software shall not be used to promote, endorse or advertise any
Modified Version, except to acknowledge the contribution(s) of the
Copyright Holder(s) and the Author(s) or with their explicit written
permission.

5) The Font Software, modified or unmodified, in part or in whole,
must be distributed entirely under this license, and must not be
distributed under any other license. The requirement for fonts to
remain under this license does not apply to any document created
using the Font Software.

TERMINATION
This license becomes null and void if any of the above conditions are
not met.

DISCLAIMER
THE FONT SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO ANY WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT
OF COPYRIGHT, PATENT, TRADEMARK, OR OTHER RIGHT. IN NO EVENT SHALL THE
COPYRIGHT HOLDER BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY,
INCLUDING ANY GENERAL, SPECIAL, INDIRECT, INCIDENTAL, OR CONSEQUENTIAL
DAMAGES, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING
FROM, OUT OF THE USE OR INABILITY TO USE THE FONT SOFTWARE OR FROM
OTHER DEALINGS IN THE FONT SOFTWARE.
```
