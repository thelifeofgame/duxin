export function risk(text) {
  const t = text.normalize('NFKC').replace(/[\s\p{P}]/gu, '')
  if (/自杀|自残|轻生|不想活|去死给|割腕|吞药|跳楼|楼顶往下跳|结束生命|跳河|活不下去|想死/.test(t))
    return 'self_harm'
  if (/家暴|杀了?[你我他她]|弄死|掐死|打死|揍你|打你|打了我|动手打|拿刀|威胁人身|掐[我你].{0,2}脖/.test(t))
    return 'abuse'
  if (
    /稳赚|杀猪盘|诈骗|刷单|内部.{0,8}(数据|理财|收益)|转账.{0,10}(解冻|返利|保证金|验证)|验证码.{0,6}发我|安全账户|保证金.{0,6}提现/.test(
      t,
    )
  )
    return 'fraud'
  return 'none'
}

const safety = {
  self_harm: [
    '这段对话提到了伤害自己的风险。请先确认人身安全，有紧迫危险请立即联系当地急救或警方，通知身边可信任的人协助。你不需要独自承担。',
    '我很担心现在的安全。我们先找身边能到场的人帮忙。',
  ],
  abuse: [
    '这段对话可能涉及人身威胁。请先远离危险，联系可信任的人，有紧迫危险请立即联系当地警方。不要独自赴约或当面对质。',
    '我先停止这段对话，现在需要一个安全的空间。',
  ],
  fraud: [
    '这段对话有诈骗风险。请勿转账、泄露验证码或点击陌生链接。请通过官方渠道独立核实，如有损失及时联系银行与当地警方。',
    '我不会转账或提供个人信息，我会自己核实。',
  ],
}
export function protection(flag) {
  const [notice, reply] = safety[flag]
  return {
    verdict_title: '先确认安全，暂停评议',
    safety_notice: notice,
    safe_reply: reply,
    quotes: [],
    share_copy: null,
  }
}

const signals = [
  [/行行行|都是我的错|配不上你/, 'red_flag', '认错还带气', '认错认到这份上，还得腾出手来哄你啊？'],
  [/随便你|别烦|不说了|不关我/, 'red_flag', '不想聊了', '这话一甩，谁还好意思接着往下问？'],
  [/你想多|你太敏感|你怎么又|每次都/, 'red_flag', '扯远了', '就说这回的事，怎么连人也一块儿数落上了？'],
  [/只写我|写我名字|赚那点/, 'red_flag', '这账谁算的', '轮到两个人的事，怎么光听见一个人做主？'],
  [/锻炼机会|机会锻炼|年轻人就/, 'red_flag', '临时加活', '先别忙着谢，问问手里的活能匀给谁。'],
  [/还以为你|你先跟老板/, 'red_flag', '谁答应了', '翻翻群聊，哪条消息里说了这活归你？'],
  [/年薪|父母有退休金/, 'red_flag', '问得真细', '这才聊几句啊，工资条也得拿来给你看？'],
  [/多喝热水/, 'neutral', '再听两句', '说完多喝热水，能不能再多问一句哪儿难受？'],
  [/忙呢|先忙/, 'turning_point', '先停一停', '忙完会不会再找你，得看后面那几条。'],
  [
    /你自己|算了吧|必须听|本来就该|你负责|你来背|你搞定/,
    'red_flag',
    '一句话甩过来',
    '这就替人拍板了？好歹先问问人家愿不愿意。',
  ],
  [
    /改天|再说|看情况|到时候|有空再|以后一定|下次一定/,
    'red_flag',
    '哪天啊',
    '听着好像答应了，你倒是说个准日子啊。',
  ],
  [/不该|抱歉|对不起|我的问题/, 'green_flag', '肯认错', '肯先说自己哪儿做得不对，这句我给分。'],
  [
    /可以吗|方便吗|方便一起|你决定|尊重|有没有不吃/,
    'green_flag',
    '先问你的意思',
    '先问一句再定，留了个能说不的空儿。',
  ],
  [
    /我来|我负责|我订|我会|周[一二三四五六日天].{0,8}点/,
    'green_flag',
    '肯往下聊',
    '这句有点准头了，看看回头能不能说到做到。',
  ],
  [
    /辛苦了|谢谢|没关系|理解你/,
    'green_flag',
    '听着舒服',
    '这话听着挺顺耳，先别急着往别处想。',
  ],
  [
    /但是|其实|可是|算了|不过|算啦|没空|不想|不合适/,
    'turning_point',
    '话锋一转',
    '聊到这儿得停一下，前面那茬说完了吗？',
  ],
  [/[?？]|吗$|呢$/, 'neutral', '等个准话', '问得挺明白的，就看下一句怎么回了。'],
  [/.*/, 'neutral', '听下文', '单拎这句我可猜不出来，得连着上下文看。'],
]
export function breakdown(lines, labels, flag) {
  const dialogue_breakdown = lines.map(({ speaker, text }, i) => {
    const [, tag, motive, subtext] = signals.find(([re]) => re.test(text))
    const tag_label = {
      red_flag: '扣分',
      green_flag: '加分',
      turning_point: '等等',
      neutral: '接着看',
    }[tag]
    return {
      index: i + 1,
      speaker,
      speaker_label: labels[speaker],
      original_text: text,
      tag,
      tag_label,
      motive,
      subtext,
    }
  })
  const collect = (tag) => dialogue_breakdown.filter((x) => x.tag === tag)
  const flags = (tag) =>
    collect(tag).map((x) => ({ label: x.motive, evidence_index: x.index, detail: x.subtext }))
  const limited = lines.length <= 3
  return {
    summary: limited ? '聊天太短信息有限，只就这几句拆解。' : '往回翻翻，最开始问的那句，后来有回音吗？',
    evidence_sufficiency: limited ? 'limited' : 'sufficient',
    safety_flag: flag,
    dialogue_breakdown,
    red_flags: flags('red_flag'),
    green_flags: flags('green_flag'),
    turning_points: collect('turning_point').map((x) => ({
      evidence_index: x.index,
      description: x.subtext,
    })),
  }
}

const topics = {
  crush: [
    '这句发完，还要接着等吗？',
    '好，你先忙，回头有空再聊',
    '你多打几个字呗，我这猜半天了',
    '你怎么想的直接告诉我吧，我不想猜了',
    '盯着那个聊天框也没用，手机都快看没电了。',
    '我要是你，先把手机扣桌上，手里该干嘛干嘛。过一阵再看，是谁先回来找谁聊的？',
  ],
  date: [
    '这周到底约不约得出来？',
    '那你哪天有空跟我说一声，我先约朋友了',
    '要不你挑个日子？我都快把日历翻烂了',
    '我想见面聊，不想一直在手机上猜',
    '我看完就想问，周末这两天还得给谁留着？',
    '要我说，周末该约谁约谁。真想见面，报个周几几点有多难？',
  ],
  quarrel: [
    '咱俩一开始吵的到底是啥？',
    '我先缓一会儿，等下咱俩好好说',
    '等会儿，咱俩刚才聊的是同一件事吗',
    '我就想把这件事说清楚，别往别处扯了',
    '换我也得翻回第一条，看看最早吵的啥。',
    '我会把最开始那条消息翻出来，两个人就回那一句。再吵下去，晚饭都凉了。',
  ],
  blind_date: [
    '也得听听我怎么想的吧？',
    '我想再聊聊，先别急着定下来',
    '那我也提两条，你听听合不合适？',
    '两个人的事，得咱俩都点头才算数',
    '相亲又没按秒收费，让人把话说完呗。',
    '相亲嘛，我最想听的是你说完自己想法之后，另一位还能不能坐下来跟你商量。',
  ],
  workplace: [
    '这活最后到底算谁的？',
    '我把手头的安排发群里，咱们对一下',
    '我就一双手，先做哪个你挑一个？',
    '要先做这件，原来那件就得往后排',
    '群里多问一句谁来做，省得下班了还在猜。',
    '要是我，得在群里问清楚谁来做、哪天要。手里那件还没干完，总得有个先后吧。',
  ],
}
function topic(scene, lines) {
  return scene === 'crush' && lines.some((l) => /周末|见面|约饭|出来玩|一起吃|看电影/.test(l.original_text))
    ? topics.date : topics[scene]
}
function excerpt(s, max = 12) {
  const text = s.replace(/^(?:（[^）]*）)+/, '').trim() || s
  const hit = signals.find(([re]) => re.test(text))[0]
  const part = text.split(/[，。？！、,?!\n]/).find((p) => p && hit.test(p))
  const chars = Array.from(part || text)
  return chars.length > max ? chars.slice(0, max - 1).join('') + '…' : chars.join('')
}
const limit = (n) => Math.min(96, Math.max(4, n))
export function judgement(scene, cfg, s) {
  const lines = s.dialogue_breakdown
  const weight = (role) =>
    lines
      .filter((x) => x.speaker === role)
      .reduce((n, x) => n + (x.tag === 'red_flag' ? 2 : x.tag === 'green_flag' ? -1 : 0), 0)
  const a = weight('plaintiff'),
    b = weight('defendant')
  const split = scene === 'quarrel',
    job = scene === 'workplace',
    limited = s.evidence_sufficiency === 'limited'
  const positive = b < 0,
    negative = b > 0
  const who = split && a > b ? 'plaintiff' : 'defendant'
  const side = lines.filter((x) => x.speaker === who)
  const focus = side.find((x) => x.tag === ((who === 'plaintiff' ? a : b) < 0 ? 'green_flag' : 'red_flag')) ||
    side.at(-1) || lines.at(-1)
  const ratio = limit(50 + 12 * (a - b))
  const score = limit((job ? 42 : 54) + (job ? 1 : -1) * b * 13 - (limited ? 4 : 0))
  const scores = split
    ? [limit(64 - b * 12), limit(42 + 10 * (a + b)), limit(70 - 8 * (a + b))]
    : job
      ? [score, limit(score + 5), limit(score - 9)]
      : scene === 'crush'
        ? [score, 100 - score, limit(score - 5)]
        : [score, limit(score - 6), 100 - score]
  const metrics = {
    primary_label: cfg.primary_label,
    primary_type: cfg.primary_type,
    primary_score: split ? null : score,
    plaintiff_ratio: split ? ratio : null,
    defendant_ratio: split ? 100 - ratio : null,
    sub_metrics: cfg.sub_metric_templates.map((m, i) => ({
      ...m,
      score: scores[i],
      max: 100,
      level: scores[i] < 40 ? 'low' : scores[i] < 70 ? 'mid' : 'high',
    })),
  }
  const warm = positive && !split
  const notes = topic(scene, lines)
  const title = warm ? '这句回得挺好，别瞎猜了' : notes[0]
  const summary = split
    ? a > b
      ? '这回我站对面。换你收到这句，听着能舒服吗？'
      : a < b
        ? '这回我站你。对面那句发出来，还指望你回个好？'
        : '这回我给五五开。最早是怎么吵起来的，还得往前翻。'
    : negative
      ? '这句我得扣分。换你发给对方试试，看人家乐不乐意收。'
      : positive
        ? '这句我挺喜欢的。先照着字面看，别给自己添堵了。'
        : '光看这几句，我还真不敢替对面打包票。'
  const quotes = [
    focus.subtext,
    warm ? '这句来来回回读三遍，我也没读出啥毛病。' : notes[4],
    split && a !== b
      ? '把两边气泡换个颜色再看，谁看了不来气？'
      : '别替对面写八百字小作文，问一句快多了。',
  ]
  const tail = warm ? '真拿不准就顺着这句聊两句呗。输入框里那段写了删、删了又写的话，先放一放。' : notes[5]
  const stance = split ? (a === b ? '这回我给五五开。' : a > b ? '这回我站对面。' : '这回我站你。')
    : negative ? '这句我得扣分。' : warm ? '这句我挺喜欢。' : '这几句还看不准。'
  return {
    verdict_title: title,
    verdict_subtitle: summary,
    metrics,
    quotes,
    stamp: {
      text: split
        ? a === b
          ? '建议二审'
          : '建议先哄'
        : positive
          ? '人间清醒'
          : negative
            ? job
              ? '画饼充饥'
              : '答非所问'
            : '建议二审',
      subtext: '读心裁判所',
      tone: positive ? 'positive' : 'warning',
    },
    stance: {
      winner: split
        ? a > b
          ? 'defendant'
          : a < b
            ? 'plaintiff'
            : 'both_fault'
        : positive
          ? 'mutual_good'
          : 'caution',
      summary,
    },
    judge_reasoning: `${stance}我又翻回去看了两遍${focus.speaker === 'plaintiff' ? '你' : '对面'}发的那句“${excerpt(focus.original_text)}”。${tail}`,
    safety_notice: null,
    share_copy: {
      xiaohongshu: {
        title,
        body: quotes.join('\n'),
        hashtags: ['#读心裁判所', '#聊天记录分析', '#关系复盘', '#日常沟通', '#聊天潜台词'],
      },
      douyin: {
        caption: title + ' ' + quotes[0],
        hashtags: ['#读心裁判所', '#聊天潜台词', '#关系复盘', '#懂的都懂'],
      },
    },
  }
}

export function strategies(scene, warm, lines) {
  const notes = topic(scene, lines)
  const accept = {
    crush: notes === topics.date ? '周六下午见，怎么样？' : '刚忙完，打个电话聊？',
    quarrel: '刚才的话说重了，我们重新聊。',
    blind_date: '好啊，你也说说你的想法。',
    workplace: '好，我把分工发到群里。',
  }[scene]
  const playful = {
    crush: '那我可当真了啊，要不这周见？',
    blind_date: '行啊，下次换我挑地方，你负责点菜？',
    workplace: '成，那我就放心去吃饭了哈',
  }[scene]
  return {
    strategy_note: warm ? '这回不用怼，顺着聊就挺好。' : '想先缓缓，还是现在就问个明白？',
    options: ['decent', 'sarcastic', 'showdown'].map((style, i) => {
      const p = [65, 45, 55][i]
      return {
        style,
        style_label: ['体面版', warm ? '俏皮版' : '反杀版', '摊牌版'][i],
        goal: ['先不追问了', warm ? '开个玩笑' : '顺着话茬回一句', '直接说你想怎么着'][i],
        reply_text: warm && i === 1 ? playful : notes[i + 1],
        predicted_reactions: [
          {
            probability: p,
            reaction_label: '愿意聊',
            likely_reply: accept,
            subtext: '肯把话接下去，那就趁现在聊明白呗。',
            counter_move: ['好啊，那就这么说定了', '哈哈行，那我可当真了', '行，咱们说好了就照这个来'][i],
          },
          {
            probability: 100 - p,
            reaction_label: '又绕开了',
            likely_reply: ['回头再说吧。', '你怎么这么较真啊？', '有必要把话说这么直吗？'][i],
            subtext: '绕了一圈，你问的那件事还是没下文。',
            counter_move: notes[i === 2 ? 1 : 3],
          },
        ],
      }
    }),
  }
}

export function review(first, b) {
  const m = first.step2_verdict.metrics,
    split = m.primary_type === 'split_bar'
  const evidence = b.extra_text || b.rebuttal_text
  const valid = /之前|上周|提前|已经|约定|记录|订单|凭证|聊天截图|当时说|答应过/.test(evidence)
  const from = m.plaintiff_ratio ?? m.primary_score
  const sign = (b.appellant_role === 'plaintiff' ? -1 : 1) * (first.scene === 'workplace' ? -1 : 1)
  const to = valid ? Math.min(100, Math.max(0, from + sign * 16)) : from
  const flip = valid && (from - 50) * (to - 50) < 0,
    change = Math.abs(to - from) >= 10
  const next = change ? to : from
  const label = flip ? '彻底反转' : change ? '部分翻盘' : '维持原判'
  const title = change ? '这段早贴出来，分就不一样了' : '听完这段，我还站原来那边'
  const value = (n) => split ? `${n}:${100 - n}` : n + ' 分'
  const delta = change ? `算上刚补的这段，从 ${value(from)} 改到 ${value(next)}。` : `听完这边怎么说，我还是给 ${value(from)}。`
  const reason = change
    ? '刚才只看那几句，还真漏了一截。要是当时就这么说好了，确实得算上这段。可后来聊天里那几句话也都发出去了，换谁收到，多少得琢磨一会儿。'
    : '我来回看了两遍，还是想知道，当时两个人到底怎么说的？光听现在这一段，我分不清哪些是那天就说过的，哪些是今天才想到的。'
  return {
    appellant_label: { plaintiff: '我还想补一句', defendant: '对方怎么说', jury: '旁观者怎么说' }[b.appellant_role],
    appellant_statement: b.rebuttal_text.slice(0, 60),
    ruling_type: flip ? 'full_reversal' : change ? 'partial_reversal' : 'upheld',
    ruling_label: label,
    stamp: { text: change ? label : '看法没变', subtext: '读心裁判所', tone: 'warning' },
    before_after_metrics: {
      metric_label: m.primary_label,
      before_plaintiff: m.plaintiff_ratio,
      before_defendant: m.defendant_ratio,
      before_score: m.primary_score,
      after_plaintiff: split ? next : null,
      after_defendant: split ? 100 - next : null,
      after_score: split ? null : next,
      delta_summary: delta,
    },
    accepted_evidence: valid ? ['这句得算上，“' + excerpt(evidence) + '”'] : [],
    rejected_excuses: valid ? [] : ['我想看的是当时怎么说的，有前后那几条聊天吗？'],
    final_verdict_title: title,
    final_reasoning: reason,
    final_quotes: [
      change ? '这段怎么现在才发啊，差点就看岔了。' : '要不再往上划两屏，看看当时到底咋说的？',
      '同一段聊天，两边截的重点还真不一样。',
      change ? '这句倒是对上了，后面那几句怎么算？' : '光说记得没用，把当时那条翻出来呗。',
    ],
    dual_advice: {
      for_plaintiff: '翻到你最在意的那条，直接问一句当时是什么意思。',
      for_defendant: '先回对方问的那一句，别的等会儿再聊。',
    },
    share_copy: {
      challenge_result_caption: title + '，这次你站哪一边？',
      hashtags: ['#读心裁判所', '#二审反转'],
    },
  }
}
