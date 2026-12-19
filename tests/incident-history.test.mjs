import test from 'node:test';
import assert from 'node:assert/strict';
import {createIncidentHistory} from '../incident-history.mjs';

test('a retry updates history but cannot recreate a dismissed notice', () => {
    const {events, record} = createIncidentHistory();
    const send = ms => record({id:'auth'}, '模型请求', 'HTTP 401', false, 'api', ms);
    assert.equal(send(0).first, true);
    assert.equal(send(44_999).first, false);
    assert.equal(send(80_000).first, false);
    assert.equal(events.length, 1);
    assert.equal(events[0].time, 80_000);
    assert.equal(send(125_000).first, true);
});

test('new errors win even immediately after a native message', () => {
    const {record} = createIncidentHistory();
    const toast = {id:'service'};
    assert.equal(record(toast, '酒馆原始提示', 'HTTP 502', true, null, 0).first, true);
    assert.equal(record(toast, '模型请求', 'HTTP 503', false, null, 100).first, true);
    assert.equal(record(toast, '酒馆原始提示', 'HTTP 502', true, null, 200).first, false);
});

test('multiple sources for one request keep original texts but share a notice', () => {
    const {events, record} = createIncidentHistory();
    const info = {id:'auth'};
    assert.equal(record(info, '模型请求', 'HTTP 401', false, 'api', 0).first, true);
    assert.equal(record(info, '模型连接检查', 'HTTP 401 · Unauthorized', false, 'api', 100).first, false);
    assert.equal(record(info, '酒馆原始提示', '401 Unauthorized', true, 'api', 200).first, false);
    assert.deepEqual(events.map(e => e.raw), ['401 Unauthorized', 'HTTP 401 · Unauthorized', 'HTTP 401']);
    assert.equal(record(info, '酒馆原始提示', '401 Invalid key', true, 'api', 300).first, true);
});

test('switching pages and cycling the history list do not reset dismissal', () => {
    const {events, record} = createIncidentHistory();
    const error = {id:'unknown'};
    record(error, '页面运行错误', 'first', false, null, 0);
    for (let i = 1; i <= 15; i++) {
        assert.equal(record(error, '页面运行错误', String(i), false, null, i).first, true);
    }
    assert.equal(record(error, '页面运行错误', 'first', false, 'api', 500).first, false);
    assert.equal(events.length, 12);
    assert.equal(events[0].page, 'api');
});
