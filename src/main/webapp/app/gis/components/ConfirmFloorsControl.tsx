import React, { useId, useState } from 'react';
import { DEFAULT_FLOOR_HEIGHT, FieldHouse, MAX_BUILDING_FLOORS, validateBuildingProperties } from '../utils/fieldHouseGeometry';

interface Props {
  house: FieldHouse;
  busy: boolean;
  onSave: (house: FieldHouse) => Promise<void>;
}

const QUICK_FLOORS = [1, 2, 3, 4, 5, 6];
const FIRST_TYPED_FLOOR = QUICK_FLOORS.length + 1;
const SAVE_FAILED = 'Chưa lưu được số tầng. Kiểm tra kết nối hoặc quyền rồi thử lại.';

/**
 * One-tap floor count confirmed on site. Saves the count as an officer-verified height (floors × 3.5 m) and keeps every
 * other property of the building as it was.
 */
export function ConfirmFloorsControl({ house, busy, onSave }: Props) {
  const titleId = useId();
  const inputId = useId();
  const [typed, setTyped] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const confirmed = house.properties.heightSource === 'manual' ? (house.properties.levels ?? house.properties.floors) : undefined;
  const disabled = busy || saving;

  const save = async (floors: number) => {
    if (disabled) return;
    const next: FieldHouse = {
      ...house,
      properties: {
        ...house.properties,
        floors,
        levels: floors,
        height: floors * DEFAULT_FLOOR_HEIGHT,
        floorHeight: DEFAULT_FLOOR_HEIGHT,
        heightSource: 'manual',
        estimated: false,
      },
    };
    const problem = validateBuildingProperties(next.properties);
    if (problem) {
      setError(problem);
      return;
    }
    setError('');
    setSaving(true);
    try {
      await onSave(next);
      setTyped('');
    } catch {
      setError(SAVE_FAILED);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="field-confirm-floors" role="group" aria-labelledby={titleId}>
      <p id={titleId} className="field-confirm-floors-title">
        Xác nhận số tầng
      </p>
      <div className="field-confirm-floors-quick">
        {QUICK_FLOORS.map(floors => (
          <button key={floors} type="button" aria-pressed={confirmed === floors} disabled={disabled} onClick={() => void save(floors)}>
            {floors}
          </button>
        ))}
      </div>
      {/* A count above the quick buttons has no pressed button, so it is named instead. */}
      {confirmed !== undefined && confirmed >= FIRST_TYPED_FLOOR && (
        <p className="field-confirm-floors-current">{`Đã xác nhận: ${confirmed} tầng`}</p>
      )}
      <form
        className="field-confirm-floors-more"
        noValidate
        onSubmit={event => {
          event.preventDefault();
          void save(Number(typed));
        }}
      >
        <label htmlFor={inputId}>{`Số tầng khác (${FIRST_TYPED_FLOOR}–${MAX_BUILDING_FLOORS})`}</label>
        <div className="field-confirm-floors-row">
          <input
            id={inputId}
            type="number"
            inputMode="numeric"
            min={FIRST_TYPED_FLOOR}
            max={MAX_BUILDING_FLOORS}
            step={1}
            value={typed}
            disabled={disabled}
            onChange={event => setTyped(event.target.value)}
          />
          <button type="submit" disabled={disabled}>
            Lưu số tầng
          </button>
        </div>
      </form>
      {error && (
        <p role="alert" className="field-error">
          {error}
        </p>
      )}
    </div>
  );
}

export default ConfirmFloorsControl;
