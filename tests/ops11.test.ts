import test from 'node:test';
import assert from 'node:assert/strict';
import { durationBucket,metricSummary } from '../domain/ops';
void test('observability keeps sampled response percentiles separate from full server errors',()=>{
  assert.equal(durationBucket(100),100);assert.equal(durationBucket(101),250);
  const common={hour:'2026-09-06T01',route:'GET /api/orders'};
  assert.deepEqual(metricSummary([{...common,status:200,bucket:100,count:94},{...common,status:200,bucket:250,count:6},{...common,status:500,bucket:30000,count:3}]),{samples:100,serverErrors:3,p95:250,estimatedRequests:1003});
  assert.equal(metricSummary([]).p95,null);
});
