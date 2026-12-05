import React, { useEffect, useState } from 'react';
import type { AppUser } from '../gis/types';
import SubjectForm from './SubjectForm';
import { DueBadges } from './SubjectDetail';
import { categoryLabel, fetchSubjects, subjectAccess, type Row } from './subjectModel';
import { displayDay } from '../shared/util/format';
import { errorText } from '../shared/util/apiError';
import { RecordItem, RecordList, RecordSection } from '../shared/patterns';
import { Alert, Button } from '../shared/ui/primitives';

/** "Diện quản lý đối tượng" section of the resident detail; hidden for accounts without subject permissions. */
export default function ResidentSubjects({
  person,
  currentUser,
}: {
  person: { id: string; full_name: string; birth_date?: string; birth_year?: number; birth_date_precision?: string };
  currentUser?: Pick<AppUser, 'role' | 'subAdminPermissions'> | null;
}) {
  const access = subjectAccess(currentUser);
  const [items, setItems] = useState<Row[]>([]);
  const [error, setError] = useState('');
  const [creating, setCreating] = useState(false);

  const load = () =>
    fetchSubjects({ residentId: person.id, status: 'ALL' })
      .then(data => setItems(data.items))
      .catch(e => setError(errorText(e)));

  useEffect(() => {
    if (!access.view) return;
    setItems([]);
    setError('');
    void load();
  }, [person.id, access.view]);

  if (!access.view) return null;
  return (
    <RecordSection title={`Diện quản lý đối tượng (${items.filter(s => s.status === 'ACTIVE').length} đang quản lý)`}>
      {error && <Alert tone="danger">{error}</Alert>}
      {items.length === 0 && !error && <p className="m-0 text-muted-foreground">Không thuộc diện quản lý đối tượng.</p>}
      {items.length > 0 && (
        <RecordList>
          {items.map(s => (
            <RecordItem
              key={s.id}
              title={categoryLabel(s.category)}
              meta={[`Từ ${displayDay(s.managed_from)}${s.managed_until ? ` đến ${displayDay(s.managed_until)}` : ''}`, s.subgroup]}
              action={
                <span className="flex flex-wrap gap-1">
                  <DueBadges subject={s} />
                </span>
              }
            />
          ))}
        </RecordList>
      )}
      {access.manage && (
        <div>
          <Button variant="outline" size="sm" onClick={() => setCreating(true)}>
            + Đưa vào diện quản lý đối tượng
          </Button>
        </div>
      )}
      <p className="m-0 text-xs text-muted-foreground">Xem và cập nhật chi tiết ở mục “Quản lý đối tượng”.</p>
      {creating && (
        <SubjectForm
          person={person}
          political={access.political}
          onSaved={() => {
            setCreating(false);
            void load();
          }}
          onClose={() => setCreating(false)}
        />
      )}
    </RecordSection>
  );
}
