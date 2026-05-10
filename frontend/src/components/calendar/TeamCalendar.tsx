import { useState } from 'react';
import { useTeamCalendar } from '../../hooks/useTeamCalendar.js';
import type { CalendarAbsence } from '@leave-tracker/shared';

function getDaysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}

export function TeamCalendar() {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);

  const { data, isLoading } = useTeamCalendar(year, month);

  const absencesByDay = new Map<number, CalendarAbsence[]>();
  if (data) {
    for (const absence of data.absences) {
      const start = new Date(absence.startDate);
      const end = new Date(absence.endDate);
      for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
        if (d.getFullYear() === year && d.getMonth() + 1 === month) {
          const day = d.getDate();
          const list = absencesByDay.get(day) ?? [];
          list.push(absence);
          absencesByDay.set(day, list);
        }
      }
    }
  }

  const prev = () => { if (month === 1) { setYear(y => y - 1); setMonth(12); } else setMonth(m => m - 1); };
  const next = () => { if (month === 12) { setYear(y => y + 1); setMonth(1); } else setMonth(m => m + 1); };

  const monthLabel = new Date(year, month - 1, 1).toLocaleString('default', { month: 'long', year: 'numeric' });
  const daysInMonth = getDaysInMonth(year, month);

  return (
    <section>
      <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 16 }}>
        <button onClick={prev}>◀ Prev</button>
        <h2 style={{ margin: 0 }}>{monthLabel}</h2>
        <button onClick={next}>Next ▶</button>
      </div>

      {isLoading ? <p>Loading...</p> : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 4 }}>
          {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
            <div key={d} style={{ fontWeight: 700, textAlign: 'center', padding: 4 }}>{d}</div>
          ))}
          {Array.from({ length: new Date(year, month - 1, 1).getDay() }).map((_, i) => (
            <div key={`empty-${i}`} />
          ))}
          {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((day) => {
            const absences = absencesByDay.get(day) ?? [];
            return (
              <div key={day} style={{ border: '1px solid #e5e7eb', borderRadius: 4, padding: 4, minHeight: 60, background: absences.length ? '#fef3c7' : 'white' }}>
                <div style={{ fontWeight: 600, fontSize: 12 }}>{day}</div>
                {absences.map((a, i) => (
                  <div key={i} style={{ fontSize: 10, background: '#fbbf24', borderRadius: 2, padding: '1px 4px', marginTop: 2 }}>
                    {a.employee.fullName.split(' ')[0]} — {a.leaveType.label}
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
