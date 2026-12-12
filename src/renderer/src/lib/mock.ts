import type { ChatMode } from '@shared/types'

export interface Suggestion {
  icon: 'sparkles' | 'code' | 'pen' | 'book'
  title: string
  description: string
  prompt: string
}

export const SUGGESTIONS: Suggestion[] = [
  {
    icon: 'sparkles',
    title: '创意灵感',
    description: '帮我 brainstorm 一个新项目',
    prompt: '请帮我 brainstorm 三个有潜力的独立产品创意，并说明目标用户与差异化。'
  },
  {
    icon: 'code',
    title: '编程助手',
    description: '帮我分析一段代码',
    prompt: '我想优化一段 React 组件的渲染性能，请给我一份排查清单和常见优化手段。'
  },
  {
    icon: 'pen',
    title: '写作助手',
    description: '帮我优化一篇文章',
    prompt: '帮我把下面这段话改得更简洁、更有说服力（我先描述一下这段内容的主题）。'
  },
  {
    icon: 'book',
    title: '学习助手',
    description: '帮我解释一个复杂概念',
    prompt: '请用一个生活化的比喻解释「向量数据库」，并说明它解决什么问题。'
  }
]

function quote(prompt: string): string {
  const clean = prompt.replace(/\s+/g, ' ').trim()
  return clean.length > 36 ? `${clean.slice(0, 36)}…` : clean || '这个问题'
}

export function mockAnswer(prompt: string, mode: ChatMode): string {
  const topic = quote(prompt)
  const footer = '\n\n> 演示模式：当前模型未配置 API Key，以上内容为本地模拟回复。在「设置 → 模型管理」中填入密钥后即可获得真实回答。'

  if (mode === 'image') {
    return `我可以这样为你生成图片：

- **主体**：${topic}
- **风格**：极简现代、柔和光线、干净背景
- **构图**：主体居中，留白充足，适合作为界面配图

正在渲染画面，稍等片刻即可在下方看到结果。${footer}`
  }

  if (/代码|bug|性能|react|函数|优化/i.test(prompt)) {
    return `针对「${topic}」，我先给结论，再给可执行的排查路径。

### 结论

多数性能问题不是"代码写得不够快"，而是**渲染范围过大**与**不必要的数据流**。

### 排查清单

1. 用 React DevTools Profiler 录制一次交互，确认真正耗时的组件；
2. 检查是否把大对象作为 props 逐层传递，避免父组件每次渲染都生成新的引用；
3. 列表项是否设置了稳定且唯一的 \`key\`；
4. 高频事件（滚动、输入）是否做了节流或 \`useDeferredValue\`。

### 一个可以直接套用的写法

\`\`\`tsx
const ExpensiveList = memo(function ExpensiveList({ items }: { items: Item[] }) {
  const deferred = useDeferredValue(items)
  return deferred.map((item) => <Row key={item.id} item={item} />)
})
\`\`\`

先做第 1 步，通常能立刻定位 80% 的问题。${footer}`
  }

  if (/写|文案|文章|润色|邮件/i.test(prompt)) {
    return `关于「${topic}」，我会按「先结构，后措辞」的顺序来优化。

### 一句话目标

让读者在 3 秒内知道**你要说什么、为什么与他有关**。

### 结构建议

1. **开头给结论**：删掉铺垫，第一句就是答案；
2. **中间给依据**：一条论据一个短段落，便于扫读；
3. **结尾给动作**：明确读者下一步要做什么。

### 改写示例

| 原句 | 改写 |
| --- | --- |
| 我们做了很多努力来提升体验 | 打开速度从 3.2s 降到 0.9s |
| 欢迎随时联系我们 | 回复这封邮件，我 24 小时内给你方案 |

把原文发我，我可以逐段改写。${footer}`
  }

  return `关于「${topic}」，可以这样理解。

### 一句话概括

它的价值不在于"更复杂"，而在于把原本隐性的成本变得**可见、可度量、可优化**。

### 展开说明

- **背景**：当数据量或协作人数增长到一定规模，原本靠经验的做法会开始失效；
- **机制**：通过统一的抽象层，把变化收敛到少数几个稳定的接口；
- **收益**：迭代速度提升，问题定位时间缩短，新成员上手成本下降。

### 举个例子

\`\`\`text
输入：零散的需求 / 分散的文档
处理：收敛结构 → 建立索引 → 统一入口
输出：可检索、可复用的知识资产
\`\`\`

如果你告诉我具体场景，我可以把它落到可执行的步骤上。${footer}`
}

/** 生成一张 SVG 占位图，用于演示生图流程 */
export function mockImage(prompt: string): string {
  const text = prompt.replace(/\s+/g, ' ').trim().slice(0, 40) || 'Abstract composition'
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#eef2ff"/>
      <stop offset="55%" stop-color="#f8fafc"/>
      <stop offset="100%" stop-color="#e6f0f7"/>
    </linearGradient>
    <radialGradient id="glow" cx="35%" cy="30%" r="60%">
      <stop offset="0%" stop-color="#ffffff" stop-opacity="0.95"/>
      <stop offset="100%" stop-color="#ffffff" stop-opacity="0"/>
    </radialGradient>
    <filter id="blur"><feGaussianBlur stdDeviation="46"/></filter>
  </defs>
  <rect width="1024" height="1024" fill="url(#bg)"/>
  <circle cx="330" cy="300" r="230" fill="#cdd9ff" filter="url(#blur)" opacity="0.75"/>
  <circle cx="720" cy="700" r="260" fill="#c9e6f2" filter="url(#blur)" opacity="0.7"/>
  <circle cx="640" cy="330" r="150" fill="#e8ddff" filter="url(#blur)" opacity="0.6"/>
  <rect width="1024" height="1024" fill="url(#glow)"/>
  <g fill="none" stroke="#ffffff" stroke-opacity="0.7">
    <circle cx="512" cy="470" r="150"/>
    <circle cx="512" cy="470" r="196" stroke-opacity="0.35"/>
  </g>
  <text x="512" y="838" text-anchor="middle" font-family="Inter, -apple-system, Segoe UI, sans-serif" font-size="30" fill="#5a6474">${escapeXml(
    text
  )}</text>
  <text x="512" y="882" text-anchor="middle" font-family="Inter, -apple-system, Segoe UI, sans-serif" font-size="20" fill="#98a1b0">demo render · 1024 × 1024</text>
</svg>`
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}
