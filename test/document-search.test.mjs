import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {destination} from '../ui-a7s/src/bds/document-search.mjs'
import {destinations} from '../ui-a7s/src/bds/search-index.mjs'

test('search index covers each route with distinct query keys', () => {
  const routes = JSON.parse(readFileSync('src/config/routes.json','utf8'))
  assert.deepEqual(Object.keys(destinations).sort(),routes.map(r=>r.path).sort())
  for (const {primaryIntent,path} of routes) assert.equal(destination(primaryIntent),path,primaryIntent)
  const keys = Object.values(destinations).flatMap(s=>s.split(' '))
  assert.equal(keys.length,new Set(keys).size)
  assert.ok(keys.length >= 950)
})

test('industry aliases, punctuation, Word designs and freight variants', () => {
  for (const [query,path] of [
    ['  MECHANIC invoice ', '/invoice/auto-repair/'],
    ['attorney billing template','/invoice/law-firm/'],
    ['subcontractor invoice','/invoice/contractor/'],
    ['software development invoice','/invoice/web-development/'],
    ['window cleaning invoice','/invoice/cleaning/'],
    ['free download invoice template word','/invoice-templates/word/'],
    ['short-form bill of lading','/bill-of-lading-generator/'],
    ['bill of lading template Excel','/bill-of-lading-generator/'],
    ['no-such-document-xyz',undefined],['',undefined]
  ]) assert.equal(destination(query),path,query)
})

test('V15 industry, Spanish, freight and billing queries resolve to their assigned pages', () => {
  const cases = JSON.parse(readFileSync('scripts/expanded-search-cases.json','utf8'))
  const routes = JSON.parse(readFileSync('src/config/routes.json','utf8'))
  const added = routes.filter(r => /^P(7[1-9]|8[0-4])$/.test(r.id))
  assert.deepEqual(Object.keys(cases).sort(),[...added.map(r => r.path),'/invoice-generator/','/invoice-tracker/','/statement-of-account-template/','/accounts-receivable-aging-report/'].sort())
  const terms = Object.values(cases).flat()
  assert.equal(new Set(terms).size,terms.length)
  assert.ok(added.flatMap(r=>cases[r.path]).length >= 46)
  assert.equal(cases['/invoice-generator/'].length,2)
  assert.equal(cases['/invoice-tracker/'].length,8)
  for (const [path,queries] of Object.entries(cases)) {
    assert.ok(queries.length > 0,path)
    for (const query of queries) assert.equal(destination(query),path,query)
  }
})
