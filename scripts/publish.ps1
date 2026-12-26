# 내 깃허브 계정에 공개 저장소를 만들고, 누구나 해 볼 수 있는 주소(https://계정.github.io/runway-sim/)를 연다.
# 보통은 "깃허브에 올리기.cmd"를 더블클릭한다. -Yes를 붙이면 묻지 않고 끝까지 가고, 로그인이 필요하면 멈춘다.
param([switch]$Yes, [string]$Name = 'runway-sim', [string]$CheckUrl = '', [int]$Wait = 420, [int]$Nap = 8)

try { [Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false } catch { }
try { [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12 } catch { }
$root = Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $root
foreach ($p in @("$env:LOCALAPPDATA\Programs\GitHubCLI", "$env:LOCALAPPDATA\Programs\GitHubCLI\bin", "$env:ProgramFiles\GitHub CLI", "$env:ProgramFiles\Git\cmd", "$env:LOCALAPPDATA\Programs\Git\cmd")) {
  if (Test-Path -LiteralPath $p) { $env:PATH = $env:PATH + [IO.Path]::PathSeparator + $p }
}
function Say($text) { Write-Host $text }
function Stop-Here($why) {
  Say ''; Say "멈췄습니다. $why"
  if (-not $Yes) { Read-Host '엔터를 누르면 닫힙니다' | Out-Null }
  exit 1
}
function Have($cmd) { $null -ne (Get-Command $cmd -ErrorAction SilentlyContinue) }

if (-not (Have 'git')) { Stop-Here 'git을 찾지 못했습니다. https://git-scm.com 에서 설치한 뒤 다시 열어 주세요.' }
if (-not (Have 'gh')) { Stop-Here 'GitHub CLI를 찾지 못했습니다. https://cli.github.com 에서 설치한 뒤 다시 열어 주세요.' }
if (-not (Test-Path -LiteralPath 'dist/pages/index.html')) { Stop-Here '올릴 게임(dist/pages)이 없습니다. 폴더를 통째로 받았는지 확인해 주세요.' }

# 1. 누구의 계정인가
gh auth status *> $null
if ($LASTEXITCODE -ne 0) {
  if ($Yes) { Stop-Here '깃허브 로그인이 필요합니다. "깃허브에 올리기.cmd"를 직접 열어 로그인해 주세요.' }
  gh auth login --hostname github.com --git-protocol https --web
  gh auth status *> $null
  if ($LASTEXITCODE -ne 0) { Stop-Here '깃허브에 로그인하지 못했습니다.' }
}
$me = (gh api user --jq .login | Out-String).Trim()
if ($me -notmatch '^[A-Za-z0-9-]{1,39}$') { Stop-Here '깃허브 계정 이름을 읽지 못했습니다.' }
$repo = "$me/$Name"; $site = "https://$($me.ToLower()).github.io/$Name/"; $git = "https://github.com/$repo.git"
if (-not $CheckUrl) { $CheckUrl = $site }
Say ''
Say "깃허브 계정 $me 에 공개 저장소 $Name 을 만들고 이 폴더를 올립니다."
Say "끝나면 누구나 $site 에서 게임을 할 수 있습니다."
if (-not $Yes) { Read-Host '계속하려면 엔터, 그만두려면 이 창을 닫으세요' | Out-Null }
gh auth setup-git

# 2. 이 폴더를 저장소로. README와 설명서에 비워 둔 자리에는 실제 주소를 적는다.
$utf8 = New-Object System.Text.UTF8Encoding $false
foreach ($f in @('README.md', 'docs/USER_MANUAL_ko.md', 'docs/FINAL_REPORT.md')) {
  $p = Join-Path $root $f
  if (Test-Path -LiteralPath $p) {
    $t = [IO.File]::ReadAllText($p, $utf8)
    $n = [regex]::Replace($t, '(?s)<!--PLAY-->.*?<!--/PLAY-->', "<!--PLAY-->[$site]($site)<!--/PLAY-->")
    if ($n -cne $t) { [IO.File]::WriteAllText($p, $n, $utf8) }
  }
}
$as = @('-c', "user.name=$me", '-c', "user.email=$me@users.noreply.github.com", '-c', 'core.safecrlf=false')
if (-not (Test-Path -LiteralPath '.git')) { git init -q -b main }
git add -A
git diff --cached --quiet
if ($LASTEXITCODE -ne 0) { git @as commit -q -m 'RUNWAY 창업자 생존일지' }
$branch = (git rev-parse --abbrev-ref HEAD | Out-String).Trim()
gh repo view $repo --json name *> $null
if ($LASTEXITCODE -ne 0) {
  gh repo create $Name --public --description '이력서 10장으로 팀을 꾸려 60개월을 버티는 도트 경영 게임'
  if ($LASTEXITCODE -ne 0) { Stop-Here '저장소를 만들지 못했습니다. 위에 적힌 까닭을 확인해 주세요.' }
}
git remote get-url origin *> $null
if ($LASTEXITCODE -ne 0) { git remote add origin $git }

# 3. 소스 올리기. 자동 빌드 파일(.github/workflows/pages.yml)이 있는데 로그인 권한에 워크플로가 빠져 있으면 그 파일만 빼고 올린다.
$flow = Test-Path -LiteralPath '.github/workflows/pages.yml'
$mine = '소스를 올리지 못했습니다. 같은 이름의 저장소에 다른 내용이 있는지 확인해 주세요. 억지로 덮어쓰지는 않았습니다.'
git push -q -u origin "${branch}:main"
$auto = $flow -and ($LASTEXITCODE -eq 0)
if (-not $flow -and $LASTEXITCODE -ne 0) { Stop-Here $mine }
if ($flow -and -not $auto) {
  Say '자동 빌드 파일을 빼고 다시 올립니다.'
  git rm -r -q --cached .github/workflows
  if ($LASTEXITCODE -eq 0) { git @as commit -q --amend -m 'RUNWAY 창업자 생존일지' }
  git push -q -u origin "${branch}:main"
  if ($LASTEXITCODE -ne 0) { Stop-Here $mine }
}

# 4. 주소 열기. 자동 빌드 파일이 있으면 거기에 맡긴다. 그러면 다음부터는 소스를 올리기만 해도 게임이 바뀐다. 없으면 dist/pages에 만들어 둔 게임을 올린다.
$live = $false
if ($auto) {
  gh api -X POST "repos/$repo/pages" -f build_type=workflow *> $null
  if ($LASTEXITCODE -ne 0) { gh api -X PUT "repos/$repo/pages" -f build_type=workflow *> $null }
  $sha = (git rev-parse HEAD | Out-String).Trim(); $run = ''
  for ($i = 0; $i -lt 12 -and -not $run; $i++) {
    $run = (gh run list -R $repo --workflow pages.yml --limit 1 --commit $sha --json databaseId --jq '.[0].databaseId // empty' | Out-String).Trim()
    if (-not $run) { if ($i -eq 2) { gh workflow run pages.yml --ref main -R $repo *> $null }; Start-Sleep -Seconds $Nap }
  }
  if ($run) {
    Say '깃허브가 시험하고 빌드하는 동안 기다립니다. 4분쯤 걸립니다.'
    gh run watch $run -R $repo --exit-status --interval 15 *> $null
    $live = $LASTEXITCODE -eq 0
  }
  if (-not $live) { Say '자동 빌드가 되지 않아, 미리 만들어 둔 게임을 바로 올립니다.'; gh workflow disable pages.yml -R $repo *> $null }
}
if (-not $live) {
  # dist/pages에 만들어 둔 게임을 gh-pages 가지에 올리면 깃허브가 바로 내보낸다
  $tmp = Join-Path ([IO.Path]::GetTempPath()) ('runway-pages-' + [Guid]::NewGuid().ToString('N').Substring(0, 8))
  Copy-Item -LiteralPath 'dist/pages' -Destination $tmp -Recurse
  foreach ($f in Get-ChildItem -LiteralPath $tmp -File | Where-Object { $_.Extension -in '.html', '.webmanifest' }) {
    $t = [IO.File]::ReadAllText($f.FullName, $utf8)
    [IO.File]::WriteAllText($f.FullName, $t.Replace('https://runway-owner.github.io/runway-sim/', $site), $utf8)
  }
  [IO.File]::WriteAllText((Join-Path $tmp '.nojekyll'), '', $utf8)
  git -C $tmp init -q -b gh-pages
  git -C $tmp add -A
  git -C $tmp @as commit -q -m '게임'
  git -C $tmp push -q -f $git 'gh-pages:gh-pages'
  if ($LASTEXITCODE -ne 0) { Stop-Here '게임을 올리지 못했습니다. 위에 적힌 까닭을 확인해 주세요.' }
  Remove-Item -LiteralPath $tmp -Recurse -Force -ErrorAction SilentlyContinue
  gh api -X POST "repos/$repo/pages" -f build_type=legacy -f 'source[branch]=gh-pages' -f 'source[path]=/' *> $null
  if ($LASTEXITCODE -ne 0) { gh api -X PUT "repos/$repo/pages" -f build_type=legacy -f 'source[branch]=gh-pages' -f 'source[path]=/' *> $null }
}
gh repo edit $repo --homepage $site *> $null

# 5. 정말 열리는지 본다
Say ''
Say '주소가 열렸는지 확인합니다. 처음에는 몇 분 걸리기도 합니다.'
$until = (Get-Date).AddSeconds($Wait); $ok = $false
while (-not $ok -and (Get-Date) -lt $until) {
  try {
    $r = Invoke-WebRequest -Uri ($CheckUrl + '?t=' + (Get-Date).Ticks) -UseBasicParsing -TimeoutSec 20
    $ok = ($r.StatusCode -eq 200) -and ($r.Content -match 'RUNWAY')
  } catch { }
  if (-not $ok) { Start-Sleep -Seconds $Nap }
}
Say ''
if ($ok) { Say '다 됐습니다. 이 주소를 보내면 누구나 할 수 있습니다.' } else { Say '올리기는 끝났습니다. 주소는 몇 분 뒤에 열립니다. 저장소의 Settings → Pages에서 상태를 볼 수 있습니다.' }
Say "게임    $site"
Say "저장소  https://github.com/$repo"
if (-not $Yes) { if ($ok) { Start-Process $site }; Read-Host '엔터를 누르면 닫힙니다' | Out-Null }
if ($ok) { exit 0 } else { exit 3 }
