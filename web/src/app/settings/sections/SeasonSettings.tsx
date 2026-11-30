"use client";

/**
 * 시즌 테마, 효과별 켜기·끄기, 입자 공통 설정을 순서대로 보여 준다.
 *
 * 선택 표시는 다른 설정처럼 부트 스크립트가 심는 시즌 data 속성을
 * 보는 CSS가 칠한다. aria-checked는 같은 속성을 외부 저장소처럼 구독해 따라간다.
 */
import Link from "next/link";
import { SEASON_EFFECT_LAYER_OPTIONS } from "../../../features/settings/state/settingOptions";
import { SettingsRadioGroup } from "../../../features/settings/ui/SettingsRadioGroup";
import { SettingsDescription, SettingsHeading, SettingsSection } from "../../../features/settings/ui/SettingsSection";
import { OptionCard } from "../../../features/settings/ui/OptionCard";
import { SegmentGroup, SegmentItem } from "../../../features/settings/ui/Segmented";
import { Switch } from "../../../features/settings/ui/Switch";
import {
  setSeasonSnow,
  setSeasonSnowAmount,
  setSeasonSnowBehindCards,
  setSeasonThemePreference,
  setSeasonWeather,
} from "../../../features/seasonal/SeasonController";
import {
  SEASON_SNOW_AMOUNTS,
  SEASON_THEMES,
  type SeasonThemePreference,
} from "../../../features/seasonal/seasonPolicy";
import { useSeasonSnow, useSeasonSnowAmount, useSeasonSnowBehindCards, useSeasonThemePreference, useSeasonWeather } from "../../../features/seasonal/useSeasonSettings";
import { SEASON_WEATHER_EFFECTS, SEASON_WEATHER_IDS, type SeasonWeatherId } from "../../../features/seasonal/seasonWeatherPolicy";
import { optionClass, selectionStyles } from "./selection";
import styles from "./sections.module.css";

/** 시즌 테마 선택지다. 자동·끔 뒤에 seasonPolicy의 등록표 순서대로 둔다. */
const SEASON_THEME_OPTIONS: readonly { value: SeasonThemePreference; label: string; description: string }[] = [
  { value: "auto", label: "자동", description: "날짜에 맞춰 계절이나 행사 테마로 바뀝니다." },
  { value: "off", label: "끔", description: "장식 없이 기본 화면으로 봅니다." },
  ...SEASON_THEMES.map((theme) => ({ value: theme.id, label: theme.label, description: theme.description })),
];

/** 계절 효과 위치는 "카드 뒤에 숨기기" 스위치 하나로 보여 준다. 켬이 behind다. */
const SEASON_BEHIND_CARDS_OPTION = SEASON_EFFECT_LAYER_OPTIONS[1];

export function SeasonThemeSection() {
  const seasonTheme = useSeasonThemePreference();
  const seasonSnow = useSeasonSnow();
  const seasonSnowAmount = useSeasonSnowAmount();
  const snowBehindCards = useSeasonSnowBehindCards();

  return (
    <SettingsSection>
      <SettingsHeading title="시즌 테마" />
      <SettingsDescription relaxed>
        소개 카드와 광장 카드 등에 계절·행사 장식을 둡니다. 본문과 기록 내용은 그대로입니다.
      </SettingsDescription>
      <SettingsRadioGroup value={seasonTheme}
        role="radiogroup"
        aria-label="시즌 테마"
        className={styles.compactGrid}
      >
        {SEASON_THEME_OPTIONS.map((option) => (
          <OptionCard value={option.value}
            key={option.value}
            size="sm"
            label={option.label}
            description={option.description}
            checked={seasonTheme === option.value}
            onSelect={() => setSeasonThemePreference(option.value)}
            className={optionClass(selectionStyles.optCard)}
            checkClassName={selectionStyles.optCheck}
            data-option="season-theme"
            data-value={option.value}
          />
        ))}
      </SettingsRadioGroup>

      <div className={styles.seasonEffects}>
        <div className={styles.seasonEffectsHeading}>
          <div>
            <h3>계절 효과</h3>
            <p>현재 테마에 해당하는 효과만 재생합니다. 모션을 끄면 모두 멈춥니다.</p>
          </div>
          <Link href="/settings/style-guide/#particle-preview" className={styles.seasonPreviewLink}>효과 미리보기</Link>
        </div>
        <div className={styles.seasonEffectsGrid} role="group" aria-label="테마별 계절 효과">
          <SeasonEffectSwitch option="season-snow" label="눈 내리기" description="겨울·크리스마스" enabled={seasonSnow}
            toggle={() => setSeasonSnow(!seasonSnow)} />
          {SEASON_WEATHER_IDS.map((effect) => <SeasonWeatherToggle key={effect} effect={effect} />)}
        </div>
        <h4 className={styles.seasonSharedHeading}>공통 설정</h4>
        <SeasonEffectSwitch option="season-snow-behind-cards" label={SEASON_BEHIND_CARDS_OPTION.label} enabled={snowBehindCards}
          description={SEASON_BEHIND_CARDS_OPTION.description}
          toggle={() => setSeasonSnowBehindCards(!snowBehindCards)} />
        <div className={`${styles.seasonEffectTile} ${styles.seasonEffectAmount}`}>
          <div>
            <div className={styles.seasonTileTitle}>효과 양</div>
            <p className={styles.seasonTileNote}>눈·벚꽃·비·낙엽에 공통으로 적용합니다.</p>
          </div>
          <SegmentGroup size="sm" value={seasonSnowAmount} role="radiogroup" aria-label="효과 양">
            {SEASON_SNOW_AMOUNTS.map((amount) => (
              <SegmentItem size="sm" value={amount.value}
                key={amount.value}
                onClick={() => setSeasonSnowAmount(amount.value)}
                role="radio"
                aria-checked={seasonSnowAmount === amount.value}
                className={optionClass(selectionStyles.optSeg)}
                data-option="season-snow-amount"
                data-value={amount.value}
              >
                {amount.label}
              </SegmentItem>
            ))}
          </SegmentGroup>
        </div>
      </div>
    </SettingsSection>
  );
}

function SeasonWeatherToggle({ effect }: { effect: SeasonWeatherId }) {
  const enabled = useSeasonWeather(effect);
  const { label, themeLabel } = SEASON_WEATHER_EFFECTS[effect];
  return <SeasonEffectSwitch option={`season-${effect}`} label={label} description={themeLabel} enabled={enabled}
    toggle={() => setSeasonWeather(effect, !enabled)} />;
}

function SeasonEffectSwitch({ option, label, description, enabled, toggle }: {
  option: string; label: string; description: string; enabled: boolean; toggle: () => void;
}) {
  return (
    <div className={styles.seasonEffectTile}>
      <div>
        <div className={styles.seasonTileTitle}>{label}</div>
        <p className={styles.seasonTileNote}>{description}</p>
      </div>
      <Switch checked={enabled} onToggle={toggle} aria-label={label}
        className={optionClass(selectionStyles.optSwitch)} thumbClassName={selectionStyles.optSwitchThumb}
        data-option={option} data-value="true" />
    </div>
  );
}
