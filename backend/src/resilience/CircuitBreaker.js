import {
  CIRCUIT_BREAKER_FAILURE_THRESHOLD,
  CIRCUIT_BREAKER_COOLDOWN_MS,
} from '../config/constants.js';
import HealthLog from '../models/HealthLog.js';

/**
 * CircuitBreaker — Prevents hammering a dead or blocking source.
 * 
 * WHY THIS MATTERS:
 * When a source starts returning 403s or rate-limiting you, continuing to
 * send requests does three things, all bad:
 * 1. Wastes your resources (requests that will fail)
 * 2. Increases your chance of a permanent IP ban
 * 3. Potentially triggers higher-level detection (you look MORE like a bot)
 * 
 * The circuit breaker pattern stops this cycle. After N consecutive failures,
 * it "opens" the circuit — all requests fail immediately without making
 * network calls. After a cooldown period, it lets ONE probe request through.
 * If that succeeds, the circuit closes and normal operation resumes.
 * 
 * STATE MACHINE:
 * CLOSED (normal) → failures exceed threshold → OPEN (blocking)
 * OPEN → cooldown expires → HALF_OPEN (testing)
 * HALF_OPEN → probe succeeds → CLOSED
 * HALF_OPEN → probe fails → OPEN (reset cooldown)
 */

const STATES = {
  CLOSED: 'closed',
  OPEN: 'open',
  HALF_OPEN: 'half-open',
};

class CircuitBreaker {
  constructor() {
    // Per-source circuit breaker state
    this.circuits = new Map();
  }

  /**
   * Get or initialize a circuit for a source.
   */
  _getCircuit(source) {
    if (!this.circuits.has(source)) {
      this.circuits.set(source, {
        state: STATES.CLOSED,
        failureCount: 0,
        lastFailureTime: null,
        lastStateChange: new Date(),
        totalTrips: 0,       // How many times this circuit has opened
      });
    }
    return this.circuits.get(source);
  }

  /**
   * Check if a request should be allowed through.
   * Call this BEFORE making a request.
   * 
   * @param {string} source — The source identifier (e.g., "remotive")
   * @returns {{ allowed: boolean, state: string }}
   */
  canRequest(source) {
    const circuit = this._getCircuit(source);

    switch (circuit.state) {
      case STATES.CLOSED:
        return { allowed: true, state: STATES.CLOSED };

      case STATES.OPEN: {
        // Check if cooldown has expired
        const elapsed = Date.now() - circuit.lastFailureTime;
        if (elapsed >= CIRCUIT_BREAKER_COOLDOWN_MS) {
          // Transition to half-open: allow one probe request
          circuit.state = STATES.HALF_OPEN;
          circuit.lastStateChange = new Date();
          this._logEvent(source, 'circuit_breaker_half_open',
            `Cooldown expired after ${Math.round(elapsed / 1000)}s, allowing probe request`
          );
          return { allowed: true, state: STATES.HALF_OPEN };
        }

        // Still in cooldown — block the request
        const remaining = Math.round((CIRCUIT_BREAKER_COOLDOWN_MS - elapsed) / 1000);
        return {
          allowed: false,
          state: STATES.OPEN,
          retryAfterMs: CIRCUIT_BREAKER_COOLDOWN_MS - elapsed,
          message: `Circuit open for ${source}, retry in ${remaining}s`,
        };
      }

      case STATES.HALF_OPEN:
        // Only one probe request at a time in half-open state
        // If we're already probing, block additional requests
        return { allowed: true, state: STATES.HALF_OPEN };

      default:
        return { allowed: true, state: STATES.CLOSED };
    }
  }

  /**
   * Record a successful request.
   * If in HALF_OPEN state, this closes the circuit.
   */
  recordSuccess(source) {
    const circuit = this._getCircuit(source);

    if (circuit.state === STATES.HALF_OPEN) {
      // Probe succeeded — close the circuit
      circuit.state = STATES.CLOSED;
      circuit.failureCount = 0;
      circuit.lastStateChange = new Date();
      this._logEvent(source, 'circuit_breaker_closed',
        'Probe request succeeded, circuit closed — source recovered'
      );
    } else if (circuit.state === STATES.CLOSED) {
      // Reset failure count on success (consecutive failures tracking)
      circuit.failureCount = 0;
    }
  }

  /**
   * Record a failed request.
   * If failures exceed threshold, opens the circuit.
   */
  recordFailure(source, error = '') {
    const circuit = this._getCircuit(source);
    circuit.failureCount++;
    circuit.lastFailureTime = Date.now();

    if (circuit.state === STATES.HALF_OPEN) {
      // Probe failed — re-open the circuit
      circuit.state = STATES.OPEN;
      circuit.lastStateChange = new Date();
      this._logEvent(source, 'circuit_breaker_opened',
        `Probe request failed (${error}), circuit re-opened`, 'warning'
      );
    } else if (
      circuit.state === STATES.CLOSED &&
      circuit.failureCount >= CIRCUIT_BREAKER_FAILURE_THRESHOLD
    ) {
      // Threshold exceeded — open the circuit
      circuit.state = STATES.OPEN;
      circuit.totalTrips++;
      circuit.lastStateChange = new Date();
      this._logEvent(source, 'circuit_breaker_opened',
        `${circuit.failureCount} consecutive failures (${error}), circuit opened (trip #${circuit.totalTrips})`,
        'error'
      );
    }
  }

  /**
   * Get the current state of all circuits.
   */
  getStatus() {
    const status = {};
    for (const [source, circuit] of this.circuits.entries()) {
      status[source] = {
        state: circuit.state,
        failureCount: circuit.failureCount,
        totalTrips: circuit.totalTrips,
        lastStateChange: circuit.lastStateChange,
        lastFailureTime: circuit.lastFailureTime
          ? new Date(circuit.lastFailureTime)
          : null,
      };
    }
    return status;
  }

  /**
   * Manually reset a circuit (e.g., after fixing a known issue).
   */
  reset(source) {
    this.circuits.delete(source);
    console.log(`[CircuitBreaker] Circuit reset for ${source}`);
  }

  /**
   * Log a circuit breaker event to the HealthLog collection.
   */
  async _logEvent(source, event, message, severity = 'info') {
    console.log(`[CircuitBreaker] ${source}: ${message}`);
    try {
      await HealthLog.create({ source, event, severity, message });
    } catch (err) {
      // Don't let logging failures break the circuit breaker
      console.error(`[CircuitBreaker] Failed to log event: ${err.message}`);
    }
  }
}

export default new CircuitBreaker();
