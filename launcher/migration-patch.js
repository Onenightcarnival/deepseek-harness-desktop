'use strict'

const yaml = require('yaml')
const { isDeepStrictEqual: equal } = require('node:util')
const mcp = '@deepseek-ai/dsh-mcp-client'
const models = new Set(['agent-default-model', 'llm-deepseek', 'llm-pi-ai', 'llm-openai', 'llm-anthropic'])
const agent = new Set(['agent-preset-registry', 'goal', 'compaction-basic'])
const unsafe = new Set(['__proto__', 'constructor', 'prototype'])

function parse(text) {
  const doc = yaml.parseDocument(text || '[]', {
    customTags: [{ tag: 'tag:yaml.org,2002:js', resolve: value => value }],
  })
  if (doc.errors.length || doc.warnings.length) throw new Error('invalidPatch')
  if (!doc.contents) doc.contents = doc.createNode([])
  if (!yaml.isSeq(doc.contents)) throw new Error('invalidPatch')
  const rows = doc.toJS({ maxAliasCount: 0 })
  if (!rows.every(record)) throw new Error('invalidPatch')
  return { doc, rows }
}

function record(value) {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

/** 旧版表达式及带锚点的结构不跨环境执行。 */
function portable(node) {
  let ok = true
  yaml.visit(node, (_, item) => {
    if (item?.tag || item?.anchor || yaml.isAlias(item) || unsafe.has(item?.key?.value)) ok = false
  })
  return ok
}

/** 同名模型按 id 合并，保留仅在目标出现的定义。 */
function overlay(existing, incoming) {
  if (record(incoming) && record(existing)) {
    const value = { ...existing }
    for (const [key, next] of Object.entries(incoming)) value[key] = overlay(existing[key], next)
    return value
  }
  if (Array.isArray(existing) && Array.isArray(incoming) && incoming.length &&
      [...existing, ...incoming].every(v => typeof v?.id === 'string')) {
    const index = new Map(existing.map(item => [item.id, item]))
    for (const item of incoming) index.set(item.id, overlay(index.get(item.id), item))
    return [...index.values()]
  }
  return incoming
}

function rowFields(row) {
  return Object.fromEntries(['config', 'disabled'].filter(k => Object.hasOwn(row, k)).map(k => [k, row[k]]))
}

function hosts(rows) {
  return rows.flatMap((row, outer) => Array.isArray(row.insert) ? row.insert.map((item, inner) => ({
    item, address: [outer, 'insert', inner],
  })) : [])
}

function describe(row) {
  const values = []
  for (const [k, v] of Object.entries(row.config || {})) {
    if (k === 'models' && Array.isArray(v)) values.push(v.map(model => model?.id).filter(Boolean).join(', ') || k)
    else if (k === 'providers' && record(v)) values.push(Object.keys(v).join(', ') || k)
    else if (['provider', 'model', 'default', 'selectedDefault', 'thresholdRatio', 'defaultMaxGoalRounds', 'transport'].includes(k)) {
      values.push(k + '=' + String(v).slice(0, 80))
    } else values.push(k)
  }
  if (typeof row.disabled === 'boolean') values.push('disabled=' + row.disabled)
  return values.join(', ').slice(0, 280)
}

/** 每个候选项绑定固定的目标节点，预览仅包含字段名称与非敏感摘要。 */
function patchPlan(source, target) {
  const old = parse(source)
  const next = parse(target)
  const choices = []
  const fromHosts = hosts(old.rows)
  const toHosts = hosts(next.rows)
  const duplicates = (a, b) => a.id === b.id || (a.name === mcp && a.config?.serverName === b.config?.serverName)
  for (const { item, address } of fromHosts) {
    if (item?.name !== mcp) continue
    const label = item.config?.serverName || item.id
    const matches = toHosts.filter(h => h.item && duplicates(h.item, item))
    const match = matches[0]
    const existing = match?.item
    const invalid = typeof item.id !== 'string' || !item.id || !/^[A-Za-z0-9_-]{1,32}$/.test(item.config?.serverName || '') ||
      !portable(old.doc.getIn(address, true)) || fromHosts.filter(h => h.item && duplicates(h.item, item)).length !== 1 ||
      matches.length > 1 || next.rows.some(r => r.id === item.id) ||
      (existing && (existing.name !== mcp || existing.config?.serverName !== item.config.serverName ||
        !portable(next.doc.getIn(match.address, true))))
    const replacement = { ...item, id: existing?.id || item.id }
    const status = invalid ? 'manual' : !existing ? 'new' : equal(replacement, existing) ? 'same' : 'conflict'
    choices.push({
      group: 'mcp', label: String(label || 'MCP'), status, risk: 'mcp',
      from: describe(item), to: existing && describe(existing),
      apply() {
        if (match) next.doc.setIn(match.address, next.doc.createNode(replacement))
        else next.doc.contents.add(next.doc.createNode({ insert: [replacement] }))
      },
    })
  }
  for (const [i, row] of old.rows.entries()) {
    const id = row.id
    if (!models.has(id) && !agent.has(id)) continue
    const group = models.has(id) ? 'models' : 'agent'
    const index = next.rows.findIndex(r => r.id === id)
    const current = next.rows[index]
    const input = rowFields(row)
    const before = current && rowFields(current)
    const value = overlay(before, input)
    const invalid = !portable(old.doc.contents.items[i]) || !Object.keys(input).length || (row.config && !record(row.config)) ||
      old.rows.filter(r => r.id === id).length > 1 || next.rows.filter(r => r.id === id).length > 1 ||
      (row.name && !row.name.startsWith('@deepseek-ai/')) || (current?.name && row.name && current.name !== row.name) ||
      (current && !portable(next.doc.contents.items[index]))
    const status = invalid ? 'manual' : !current ? 'new' : equal(value, before) ? 'same' : 'conflict'
    choices.push({
      group, label: id, status, from: describe(row), to: current && describe(current), risk: group === 'models' ? 'models' : null,
      apply() {
        if (!current) next.doc.contents.add(next.doc.createNode({ id, ...(row.name && { name: row.name }), ...input }))
        else for (const key of Object.keys(input)) next.doc.setIn([index, key], next.doc.createNode(value[key]))
      },
    })
  }
  return {
    choices,
    render() {
      const result = next.doc.toString({ lineWidth: 0 })
      parse(result)
      return result
    },
  }
}

module.exports = { patchPlan, parse }
