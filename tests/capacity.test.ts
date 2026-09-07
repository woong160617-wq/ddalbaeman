import { test } from 'node:test';import assert from 'node:assert/strict';
import { capacityWarnings } from '../domain/capacity/types';
test('capacity warnings distinguish approaching, exceeded and unset limits',()=>{
 const total={orders:1,boxes:9,grams:10001,volumeMm3:5,unknownWeight:0,unknownVolume:1},limit={flightId:'x',boxes:10,grams:10000,volumeMm3:0,warningPercent:90,revision:'',updatedAt:''};
 assert.deepEqual(capacityWarnings(total,limit).map(({key,exceeded})=>({key,exceeded})),[{key:'grams',exceeded:true},{key:'boxes',exceeded:false}]);
});
