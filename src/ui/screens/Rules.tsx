import { useEffect, useState, type ReactNode } from 'react'
import { dealDeck } from '../../engine'
import { Btn, Dock, IndexTabs, Shell, Talk } from '../components/common'
import type { ArtId } from '../pixel/art'
import { lookOf } from '../pixel/people'
import { Face, FlyScene, InterviewScene, MoneyScene, Npc, Pix, Typed, VaultScene } from '../pixel/Scenes'
import { useApp } from '../store'

const CREW = dealDeck({ seed: 'RULE-2027', difficulty: 'normal', capital: 10000 }, 1).ids.slice(0, 6), SHORT = CREW.slice(1, 5)
type Page = 'goal' | 'turn' | 'storm' | 'money' | 'save'
const PAGES: { id: Page; name: string; icon: ArtId; say: string }[] = [
  { id: 'goal', name: '목표', icon: 'flag', say: '예순 번의 급여일을 넘기면 돼요. 저를 비우지만 마세요.' },
  { id: 'turn', name: '순서', icon: 'paper', say: '뽑고, 나누고, 결재하고, 돌아봅니다. 이게 전부예요.' },
  { id: 'storm', name: '폭풍', icon: 'storm', say: '폭풍은 한 달 전에 알려 드려요. 도망칠 수는 없지만 준비할 수는 있어요.' },
  { id: 'money', name: '네 가지 돈', icon: 'coin', say: '서명한 날 저는 그대로예요. 돈은 한참 뒤에 옵니다.' },
  { id: 'save', name: '저장', icon: 'lock', say: '결재할 때마다 여기 넣어 둘게요. 밖으로 보내지 않아요.' },
]
/** 면접장에 지원자가 차례로 들어온다 */
function Parade({ still }: { still: boolean }) {
  const [i, setI] = useState(0)
  useEffect(() => { if (still) return; const t = setInterval(() => setI(v => (v + 1) % CREW.length), 3200); return () => clearInterval(t) }, [still])
  return <InterviewScene id={CREW[i]} dir={1} wait={[CREW[(i + 1) % 6], CREW[(i + 2) % 6]]} hired={false} talk={i} cheer={0} still={still} name="지원자" />
}
const Row = ({ pic, title, children }: { pic: ReactNode; title: string; children: ReactNode }) => <li><span className="frame" aria-hidden="true">{pic}</span><span><b>{title}</b><span className="sub">{children}</span></span></li>

export function Rules() {
  const { app, goBack } = useApp()
  const [p, setP] = useState<Page>('goal'), still = !app.prefs.motion, i = PAGES.findIndex(x => x.id === p), next = PAGES[i + 1]
  return (
    <Shell title="1분 규칙" onBack={goBack} scrollKey={p}
      view={p === 'goal' ? <FlyScene crew={SHORT} still={still} /> : p === 'turn' ? <Parade still={still} /> : p === 'money' ? <MoneyScene still={still} /> : p === 'storm' ? <VaultScene still={still} capital={10000} label="폭풍 전야" mood="nightmare" pace="normal" look={lookOf('founder')} /> : <VaultScene still={still} capital={10000} label="저장 완료" mood="story" pace="normal" look={lookOf('founder')} />}
      talk={<Talk name="통장" face={<Npc who="bank" head s={2.4} expr="talk" live={!still} />}><p><Typed key={p} text={PAGES[i].say} still={still} /></p></Talk>}
      tabs={<IndexTabs label="규칙" panel="sheet" at={p} onPick={v => setP(v as Page)} list={PAGES} />}
      dock={<Dock>{i > 0 && <Btn onClick={() => setP(PAGES[i - 1].id)}>이전</Btn>}<Btn main onClick={() => (next ? setP(next.id) : goBack())}>{next ? `다음: ${next.name}` : '알겠습니다'}</Btn></Dock>}>
      {p === 'goal' && (
        <>
          <h2>60개월을 버티세요</h2>
          <p style={{ marginTop: 6 }}>급여일을 예순 번 넘기는 것이 목표입니다. 기업가치가 높아도 급여를 못 주면 끝나고, 작은 팀으로 조용히 살아남아도 좋은 결말입니다.</p>
          <ul className="how">
            <Row pic={<Pix a="lock" s={3} />} title="끝나는 때">급여나 비용이 밀리면 다음 달 안에 그 돈을 모두 갚아야 합니다. 갚지 못하면 문을 닫습니다.</Row>
            <Row pic={<Pix a="early" s={3} />} title="짧은 판">한 해짜리 판과 ‘오늘의 한 판’은 급여일 열두 번이면 끝납니다. 오늘의 한 판은 그날 하루 누구에게나 똑같습니다.</Row>
            <Row pic={<Pix a="trophy" s={3} />} title="살아남는 길">납품, 구독, 투자, 인수, 스스로 하는 마무리까지 여러 가지입니다.</Row>
          </ul>
          <p className="note">모든 사람과 회사는 만든 이야기입니다. 능력 수치는 게임용이며 실제 채용·투자 판단에 쓰는 도구가 아닙니다. 학력, 나이, 성별, 얼굴은 데이터에 없습니다.</p>
        </>
      )}
      {p === 'turn' && (
        <>
          <h2>한 판의 순서</h2>
          <ol className="how">
            <Row pic={<Face look={lookOf(CREW[0])} head />} title="1. 이력서 10장">2~4명을 고릅니다. 면접 3번, 작업 샘플 2번으로 추정 구간을 좁힐 수 있습니다.</Row>
            <Row pic={<Pix a="check" s={3} />} title="2. 역할 나누기">여섯 가지 역할에 시간을 나눕니다. 직함이 아니라 쓰는 시간이 일을 합니다.</Row>
            <Row pic={<Pix a="stamp" s={3} />} title="3. 매달 결재">사건과 계약에 답하고 도장을 찍습니다. 결재한 달은 되돌릴 수 없습니다.</Row>
            <Row pic={<Pix a="ticket" s={2.5} />} title="해마다 오는 큰일">7월에는 인사이동이, 11월에는 인사 시즌이, 둘째 해부터 1월에는 파도가 옵니다. 모임 초대장은 예고 없이 옵니다. 거기서 만난 사람은 사기꾼일 수도 있습니다.</Row>
            <Row pic={<Pix a="ask" s={3} />} title="4. 부검과 되감기">왜 그렇게 되었는지 보고, 결정 하나만 바꿔 같은 시장을 다시 살아 봅니다.</Row>
          </ol>
        </>
      )}
      {p === 'storm' && (
        <>
          <h2>몰려오고, 몰려가고, 살아남기</h2>
          <ul className="how">
            <Row pic={<Pix a="storm" s={3} />} title="폭풍">해마다 한 번, 악재와 기회가 한꺼번에 몰려옵니다. 규칙도 하나 뒤틀립니다. 문단속을 할지, 판돈을 올릴지 한 달 전에 정합니다.</Row>
            <Row pic={<Pix a="duel" s={3} />} title="맞수와 맞대결">맞수 회사가 같은 시장에서 돈을 법니다. 폭풍의 마지막 달에는 승부를 걸어옵니다. 직접 겨뤄도 되고 맡겨도 됩니다.</Row>
            <Row pic={<Pix a="scroll" s={3} />} title="비법">둘째 달과 폭풍이 지난 달마다 셋 가운데 하나를 고릅니다. 같은 무늬 셋을 모으면 한 벌 효과가 더해집니다.</Row>
            <Row pic={<Pix a="rope" s={3} />} title="동아줄과 마지막 승부">돈이 마르기 직전에 줄이 내려옵니다. 그래도 못 갚으면 한 판에 한 번, 내 손으로 겨루는 마지막 승부가 남습니다.</Row>
            <Row pic={<Pix a="flame" s={3} />} title="기세">좋은 일이 쌓이면 찹니다. 가득 차면 한 달을 통째로 뒤집을 수 있습니다.</Row>
            <Row pic={<Pix a="horn" s={3} />} title="더 부르기">계약 금액을 더 불러 볼 수 있습니다. 부를수록 고객이 떠날 확률이 오르고, 그 확률은 단추에 적혀 있습니다.</Row>
          </ul>
        </>
      )}
      {p === 'money' && (
        <>
          <h2>서로 다른 네 가지 돈</h2>
          <ul className="how">
            <Row pic={<Pix a="docs" s={3} />} title="계약">서명한 금액. 아직 매출도 현금도 아닙니다.</Row>
            <Row pic={<Pix a="stamp" s={3} />} title="매출">검수를 통과한 금액. 아직 현금이 아닐 수 있습니다.</Row>
            <Row pic={<Pix a="mail" s={3} />} title="받을 돈">청구했지만 안 들어온 금액. 늦어지기도 합니다.</Row>
            <Row pic={<Pix a="bank" s={3} />} title="통장">실제로 들어온 돈. 급여는 여기서만 나갑니다.</Row>
          </ul>
        </>
      )}
      {p === 'save' && (
        <>
          <h2>기록은 이 브라우저에만</h2>
          <p style={{ marginTop: 6 }}>결재할 때마다 저장됩니다. 서버로 보내는 것은 없습니다.</p>
          <ul className="how">
            <Row pic={<Pix a="cal" s={3} />} title="이어하기">창을 닫아도 처음 화면에서 이어서 할 수 있습니다.</Row>
            <Row pic={<Pix a="box" s={3} />} title="옮기기와 지우기">‘지난 기록’에서 파일로 내보내고, 불러오고, 지울 수 있습니다.</Row>
          </ul>
        </>
      )}
    </Shell>
  )
}
