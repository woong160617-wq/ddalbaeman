import type { Member } from '@/domain/types';
import type { ProfitRow } from '@/domain/costs/types';
import { admin } from '@/server/auth';
import { all } from '@/server/db';
import { billingPeriod, billingToday } from '@/domain/billing';
import { ensure, uuid } from '@/domain/validation';
export async function costReport(member: Member, params: URLSearchParams) {
  admin(member);
  const period = billingPeriod(
      params.get('period') || billingToday().slice(0, 7),
    ),
    flightId = params.get('flightId');
  if (flightId) uuid(flightId);
  // Costs and job charges are aggregated separately before UNION to avoid multiplying either side.
  const rows = await all<ProfitRow>(
    `WITH selected_flights AS (
    SELECT id,code FROM flights WHERE ${flightId ? 'id=?' : "substr(datetime(departureAt,CASE timezone WHEN 'Asia/Seoul' THEN '+9 hours' WHEN 'Asia/Ho_Chi_Minh' THEN '+7 hours' ELSE '+8 hours' END),1,7)=?"}
  ), job_rows AS (
    SELECT f.id flightId,f.code flightCode,o.merchantId,o.merchantName,o.currency,
      sum(COALESCE(ar.amount,0)+COALESCE(a.amount,0)) revenue,
      sum(CASE WHEN ar.id IS NULL THEN o.fee ELSE 0 END) unbilledRevenue,
      sum(COALESCE(ap.amount,0)) driverCost,
      sum(CASE WHEN ap.id IS NULL THEN b.driverAmount ELSE 0 END) unbilledDriverCost,
      0 supplierCost,count(*) orderCount,0 carriedCost
    FROM selected_flights f JOIN shipment_flights s ON s.flightId=f.id JOIN order_flights b ON b.orderId=s.orderId JOIN orders o ON o.id=b.orderId
    LEFT JOIN invoice_lines ar ON ar.activeKey=o.id||':receivable'
    LEFT JOIN invoice_lines ap ON ap.activeKey=o.id||':payable'
    LEFT JOIN (SELECT orderId,sum(amount) amount FROM weight_adjustments GROUP BY orderId) a ON a.orderId=o.id
    WHERE o.status!='cancelled' GROUP BY f.id,o.merchantId,o.currency
  ), expense_rows AS (
    SELECT f.id flightId,f.code flightCode,a.merchantId,a.merchantName,c.currency,
      0 revenue,0 unbilledRevenue,0 driverCost,0 unbilledDriverCost,sum(a.amount) supplierCost,0 orderCount,
      sum(CASE WHEN f.id<>c.flightId THEN a.amount ELSE 0 END) carriedCost
    FROM cost_entries c JOIN cost_allocations a ON a.runId=c.allocationId LEFT JOIN shipment_flights s ON s.orderId=a.orderId
    JOIN selected_flights f ON f.id=COALESCE(s.flightId,c.flightId) WHERE c.status='posted'
    GROUP BY f.id,a.merchantId,c.currency
  ), grouped AS (
    SELECT flightId,flightCode,merchantId,max(merchantName) merchantName,currency,sum(revenue) revenue,sum(unbilledRevenue) unbilledRevenue,
      sum(driverCost) driverCost,sum(unbilledDriverCost) unbilledDriverCost,sum(supplierCost) supplierCost,sum(orderCount) orderCount,sum(carriedCost) carriedCost
    FROM (SELECT * FROM job_rows UNION ALL SELECT * FROM expense_rows) GROUP BY flightId,merchantId,currency
  ) SELECT *,count(*) OVER (PARTITION BY flightId,merchantId)>1 foreignCurrency,merchantId IS NULL unallocated
    FROM grouped ORDER BY flightCode,merchantName,currency LIMIT 1001`,
    flightId || period,
  );
  ensure(
    rows.length <= 1000,
    '집계 결과가 1,000행을 넘습니다. 항편을 선택해 조회하세요.',
    422,
  );
  return {
    period,
    flightId: flightId || '',
    rows: rows.map((r) => ({
      ...r,
      foreignCurrency: !!r.foreignCurrency,
      unallocated: !!r.unallocated,
    })),
  };
}
