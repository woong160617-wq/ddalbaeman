import { actor } from '@/server/auth';
import { respond } from '@/server/http';
import { creditMerchant, businessDay } from '@/server/services/credit/query';
import { first } from '@/server/db';
import { parseCurrency } from '@/domain/money';
import type { CreditAccount } from '@/domain/credit';
export async function GET(r: Request) {
  return respond(async () => {
    const m = await actor(),
      p = new URL(r.url).searchParams,
      merchantId = await creditMerchant(m, p.get('merchantId')),
      currency = parseCurrency(p.get('currency')),
      account = await first<CreditAccount>(
        'SELECT * FROM credit_accounts WHERE merchantId=? AND currency=?',
        merchantId,
        currency,
      );
    return {
      account,
      recommendedDue: account
        ? businessDay(account.timezone, account.dueDays)
        : null,
    };
  }, 'GET /api/credit/terms');
}
