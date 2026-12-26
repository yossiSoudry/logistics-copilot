const HOUR = 3_600_000;

/** עד N הודעות לעובד בחלון נע של שעה. */
export class HourlyLimit {
  #hits = new Map();
  constructor(max, clock = Date.now) {
    this.max = max;
    this.clock = clock;
  }
  take(user) {
    const now = this.clock();
    const recent = (this.#hits.get(user) ?? []).filter((t) => now - t < HOUR);
    const allowed = recent.length < this.max;
    if (allowed) recent.push(now);
    this.#hits.set(user, recent);
    return allowed;
  }
}

/** תקרת הוצאה יומית לכל הצוות. היום מתחלף בחצות UTC. */
export class DailyBudget {
  #day = "";
  #spent = 0;
  constructor(capUsd, clock = Date.now) {
    if (!(capUsd > 0)) throw new Error("DAILY_CAP_USD חייב להיות מספר חיובי");
    this.capUsd = capUsd;
    this.clock = clock;
  }
  get spent() {
    const today = new Date(this.clock()).toISOString().slice(0, 10);
    if (today !== this.#day) {
      this.#day = today;
      this.#spent = 0;
    }
    return this.#spent;
  }
  get exhausted() {
    return this.spent >= this.capUsd;
  }
  add(usd) {
    this.#spent = this.spent + usd;
  }
}
