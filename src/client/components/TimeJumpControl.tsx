import { CornerDownLeft, Search } from "lucide-react";
import { useState, type FormEvent } from "react";
import { MAX_TIME_INPUT_LENGTH } from "../../shared/contracts";
import { parseJumpInput } from "../../shared/time";

interface TimeJumpControlProps {
  hourStartEpoch: number | null;
  onJump: (epoch: number) => void;
  disabled?: boolean;
}

export function TimeJumpControl({
  hourStartEpoch,
  onJump,
  disabled = false,
}: TimeJumpControlProps) {
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (hourStartEpoch === null) {
      return;
    }
    const epoch = parseJumpInput(value, hourStartEpoch);
    if (epoch === null) {
      setError("请输入 HH:mm:ss 或 YYYY-MM-DD HH:mm:ss");
      return;
    }
    setError(null);
    onJump(epoch);
  };

  return (
    <form className="time-jump" onSubmit={handleSubmit}>
      <label className="time-jump__field">
        <Search size={16} aria-hidden="true" />
        <span className="sr-only">跳转到时间</span>
        <input
          type="text"
          inputMode="numeric"
          autoComplete="off"
          spellCheck={false}
          maxLength={MAX_TIME_INPUT_LENGTH}
          value={value}
          disabled={disabled || hourStartEpoch === null}
          onChange={(event) => {
            setValue(event.target.value);
            if (error) {
              setError(null);
            }
          }}
          placeholder="跳转 00:42:10"
          aria-invalid={error ? "true" : "false"}
          aria-describedby={error ? "time-jump-error" : undefined}
        />
      </label>
      <button
        className="button button--compact button--quiet"
        type="submit"
        disabled={disabled || hourStartEpoch === null || !value.trim()}
      >
        <CornerDownLeft size={15} aria-hidden="true" />
        跳转
      </button>
      {error ? (
        <span className="time-jump__error" id="time-jump-error">
          {error}
        </span>
      ) : null}
    </form>
  );
}
