const me = /^(我|本人|我方|自己|原告|甲方|me|a方?)$/i
const other = /^(对方|他|她|ta|被告|乙方|b方?)$/i
export function dialogue(text, side) {
  const names = new Map(),
    aliases = {},
    lines = []
  const tagged =
    /^(?!https?:|\d{1,2}[:：]\d{2})([^:：()（）]{1,28}?)([（(][^）)]{1,24}[)）])?\s*[:：]\s*(.+)$/i
  const labels = text
    .split(/\n/)
    .map((l) => l.trim().match(tagged)?.[1].trim())
    .filter(Boolean)
  const hasMe = labels.some((l) => me.test(l)),
    hasOther = labels.some((l) => other.test(l))
  let previous = 'defendant',
    time = ''
  for (const raw of text.split(/\n/)) {
    const line = raw.trim()
    if (!line) continue
    if (/^[（(].*(后|前|:\d\d)[)）]$|^\d{1,2}[:：]\d{2}$/.test(line)) {
      time = line
      continue
    }
    const match = line.match(tagged)
    let speaker = previous === 'defendant' ? 'plaintiff' : 'defendant'
    if (match) {
      const name = match[1].trim()
      if (me.test(name)) speaker = 'plaintiff'
      else if (other.test(name)) speaker = 'defendant'
      else if (/^(左|右)(边|方|侧)?$/.test(name))
        speaker = (name[0] === '左') === (side === 'left') ? 'plaintiff' : 'defendant'
      else {
        if (!names.has(name))
          names.set(name, hasMe === hasOther ? speaker : hasMe ? 'defendant' : 'plaintiff')
        speaker = names.get(name)
        aliases[speaker] = name
      }
    }
    lines.push({ speaker, text: time + (match ? (match[2] || '') + match[3] : line) })
    previous = speaker
    time = ''
  }
  return { lines, aliases, names: [...names.keys()] }
}
export function redact(value) {
  return value
    .replace(/[０-９Ａ-Ｚａ-ｚ＠．]/g, (c) => c.normalize('NFKC'))
    .replace(/[\u200b-\u200d\ufeff]/g, '')
    .replace(
      /(?:https?:\/\/|www\.)[^\s，。！？、」]+|[\w.+-]+@[\w.-]+\.[a-z]{2,}|(?:[\w-]+\.)+[a-z]{2,}(?:\/\S*)?/gi,
      '[已脱敏]',
    )
    .replace(
      /(?:微[信訊]|微号|v信|wx|vx|wechat|qq|电话|手机|账号|卡号|身份证)(?:号|码|是|一下)?[\s:：=]*[a-z\d_ -]{4,}|(?:\+?\d[ -]?){7,}x?|@[\w\u4e00-\u9fa5-]+|wxid_\w+/gi,
      '[已脱敏]',
    )
    .replace(
      /[\p{L}\d·]{1,20}(?<!订|到|家|去|找|在|个|回|的|选|了|问|某)(公司|集团|大学|学校|中学|学院|小区|餐厅|酒店|花园|银行)/gu,
      '某$1',
    )
    .replace(/[\p{L}\d]{1,18}(?:街道|路|街|巷|区)\d+号[\w\d楼栋室单元-]*/gu, '某地址')
    .replace(/(?:姓名|我叫|昵称|名字是|联系人)[:： ]*[\p{L}·]{2,8}/gu, '某人')
    .replace(
      /(?:张三|李四|王五|赵六|小[王张刘李赵陈孙周吴郑杨朱林徐钱胡何高马黄郭许谢梁罗])|(?!(?<=两)周年|(?<=立)马翻篇)(?:周(?![一二三四五六日末天])|(?<!谢)谢(?!谢)|[赵钱孙李吴郑王冯陈朱张刘杨黄林徐郭马胡何高许梁罗])[\p{Script=Han}]{1,2}(?=[,，。!！？”?、:：\s]|$)/gu,
      '某朋友',
    )
}
