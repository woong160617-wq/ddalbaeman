import type { Member } from '@/domain/types';
import type { ExternalEvent } from '@/domain/integrations/types';
import {
  externalInput,
  normalizeExternal,
} from '@/domain/integrations/validation';
import { ensure, text, AppError } from '@/domain/validation';
import { admin } from '@/server/auth';
import { first, database, statement, id, now } from '@/server/db';
import { digest } from '../packing/files';
import { getProvider } from './providers';
export async function ingestEvents(m: Member, v: Record<string, unknown>) {
  admin(m);
  const provider = await getProvider(v.providerId, v.providerRevision || '');
  ensure(
    Array.isArray(v.rows) && v.rows.length > 0 && v.rows.length <= 10,
    '한 번에 1~10개 이벤트를 등록하세요.',
  );
  ensure(
    v.source === 'manual' || v.source === 'file',
    '입력 출처를 확인하세요.',
  );
  const filename = text(v.filename || '', '파일 이름', 180, false),
    results = [];
  for (let i = 0; i < v.rows.length; i++) {
    try {
      const input = externalInput(v.rows[i]),
        fingerprint = await digest(JSON.stringify(input)),
        prior = await first<ExternalEvent & { fingerprint: string }>(
          'SELECT * FROM external_events WHERE providerId=? AND externalId=?',
          provider.id,
          input.externalId,
        );
      if (prior) {
        ensure(
          prior.fingerprint === fingerprint,
          '같은 이벤트 ID에 다른 내용이 등록되어 있습니다.',
          409,
        );
        results.push({
          index: i,
          id: prior.id,
          status: prior.status,
          duplicate: true,
          error: '',
        });
        continue;
      }
      const event = normalizeExternal(input, provider),
        key = id(),
        stamp = now();
      try {
        const written = await database().batch([
          statement(
            "INSERT INTO external_events(id,providerId,providerName,providerRevision,externalId,fingerprint,refType,reference,code,stage,occurredAt,location,note,source,filename,status,targetId,error,attempts,revision,createdAt,updatedAt) SELECT ?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'pending','','',0,?,?,? WHERE EXISTS(SELECT 1 FROM integration_providers WHERE id=? AND revision=? AND active=1)",
            key,
            provider.id,
            provider.name,
            provider.revision,
            event.externalId,
            fingerprint,
            event.refType,
            event.reference,
            event.code,
            event.stage,
            event.occurredAt,
            event.location,
            event.note,
            v.source,
            filename,
            key,
            stamp,
            stamp,
            provider.id,
            provider.revision,
          ),
          statement(
            "INSERT INTO integration_audit(id,subjectId,action,record,actorId,actorName,createdAt) SELECT ?,?,'received',?,?,?,? WHERE EXISTS(SELECT 1 FROM external_events WHERE id=?)",
            id(),
            key,
            JSON.stringify({
              provider: provider.name,
              input,
              stage: event.stage,
              source: v.source,
              filename,
            }),
            m.id,
            m.name,
            stamp,
            key,
          ),
        ]);
        ensure(
          written[0].meta.changes === 1,
          '운송사 설정이 변경되거나 중지되었습니다. 다시 선택하세요.',
          409,
        );
      } catch (e) {
        const saved = await first<{
          id: string;
          fingerprint: string;
          status: string;
        }>(
          'SELECT * FROM external_events WHERE providerId=? AND externalId=?',
          provider.id,
          event.externalId,
        );
        if (!saved) throw e;
        ensure(
          saved.fingerprint === fingerprint,
          '같은 이벤트 ID에 다른 내용이 등록되어 있습니다.',
          409,
        );
        results.push({
          index: i,
          id: saved.id,
          status: saved.status,
          duplicate: true,
          error: '',
        });
        continue;
      }
      results.push({
        index: i,
        id: key,
        status: 'pending',
        duplicate: false,
        error: '',
      });
    } catch (e) {
      if (!(e instanceof AppError)) throw e;
      results.push({
        index: i,
        id: '',
        status: 'invalid',
        duplicate: false,
        error: e.message,
      });
    }
  }
  return { results };
}
