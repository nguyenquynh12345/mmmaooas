import { startPublisher, stopPublisher } from './publisher.js';
import { startMetricsCrawler, stopMetricsCrawler } from './metricsCrawler.js';

export function startWorkers() {
  startPublisher();
  startMetricsCrawler();
}

export function stopWorkers() {
  stopPublisher();
  stopMetricsCrawler();
}
