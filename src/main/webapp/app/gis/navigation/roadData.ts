import axios from 'axios';
import { buildRoadGraph, RoadCollection, RoadGraph } from './roadGraph';

let roads: Promise<RoadCollection> | null = null;
let graph: Promise<RoadGraph> | null = null;

/** Raw road lines (© OpenStreetMap contributors), downloaded once per page and shared with the graph; a failed load is retried next time. */
export function loadRoads(): Promise<RoadCollection> {
  roads ??= axios.get<RoadCollection>('/api/gis/roads').then(
    ({ data }) => data,
    error => {
      roads = null;
      throw error;
    },
  );
  return roads;
}

/** Road network built from the shared download; a failed load is retried next time. */
export function loadRoadGraph(): Promise<RoadGraph> {
  graph ??= loadRoads()
    .then(buildRoadGraph)
    .catch(error => {
      graph = null;
      throw error;
    });
  return graph;
}

/** Test hook. */
export function resetRoadGraph() {
  roads = null;
  graph = null;
}
