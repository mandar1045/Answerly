"""Comprehensive tests for the Python algorithms library."""

from __future__ import annotations

import math
import random

from algorithms import (
    BruteForceLRUCache,
    DijkstraShortestPaths,
    FenwickTree,
    IntervalTree,
    KMPMatcher,
    KahnTopologicalSorter,
    LRUCache,
    NaiveDisjointSet,
    NaiveIntervalIndex,
    NaivePrefixDictionary,
    NaivePrefixSumArray,
    NaivePrimeChecker,
    NaiveRangeArray,
    NaiveStringMatcher,
    NaiveTopologicalSorter,
    PrimeSieve,
    QuadraticDijkstra,
    SegmentTreeLazyPropagation,
    Trie,
    UnionFind,
)


def test_segment_tree_matches_naive_updates_and_queries() -> None:
    values = [5, -2, 7, 3, 9, 1, 4, -6]
    optimized = SegmentTreeLazyPropagation(values)
    reference = NaiveRangeArray(values)

    operations = [
        ("add", 1, 4, 3),
        ("sum", 0, 7, None),
        ("add", 3, 7, -2),
        ("sum", 2, 5, None),
        ("add", 0, 0, 100),
        ("sum", 0, 0, None),
    ]

    for kind, left, right, delta in operations:
        if kind == "add":
            optimized.range_add(left, right, delta)
            reference.range_add(left, right, delta)
        else:
            assert optimized.range_sum(left, right) == reference.range_sum(left, right)

    assert optimized.to_list() == reference.to_list()


def test_segment_tree_large_scale_deterministic_workload() -> None:
    random.seed(7)
    values = [random.randint(-1000, 1000) for _ in range(1024)]
    optimized = SegmentTreeLazyPropagation(values)
    reference = NaiveRangeArray(values)

    for _ in range(200):
        left = random.randint(0, len(values) - 1)
        right = random.randint(left, len(values) - 1)
        delta = random.randint(-50, 50)
        optimized.range_add(left, right, delta)
        reference.range_add(left, right, delta)

    for _ in range(200):
        left = random.randint(0, len(values) - 1)
        right = random.randint(left, len(values) - 1)
        assert optimized.range_sum(left, right) == reference.range_sum(left, right)


def test_dijkstra_matches_quadratic_reference() -> None:
    edges = [
        (0, 1, 4),
        (0, 2, 1),
        (2, 1, 2),
        (1, 3, 1),
        (2, 3, 5),
        (3, 4, 3),
        (1, 4, 7),
    ]
    optimized = DijkstraShortestPaths(5, edges)
    reference = QuadraticDijkstra(5, edges)

    assert optimized.shortest_paths(0) == reference.shortest_paths(0)


def test_dijkstra_handles_large_sparse_graph() -> None:
    node_count = 750
    edges = [(index, index + 1, 1) for index in range(node_count - 1)]
    edges.extend((index, min(node_count - 1, index + 5), 3) for index in range(node_count - 5))

    solver = DijkstraShortestPaths(node_count, edges)
    distances = solver.shortest_paths(0)

    assert distances[0] == 0
    assert distances[-1] < math.inf
    assert distances[10] <= 10


def test_lru_cache_matches_reference_eviction_order() -> None:
    optimized = LRUCache[int, str](capacity=3)
    reference = BruteForceLRUCache[int, str](capacity=3)

    actions = [
        ("put", 1, "a"),
        ("put", 2, "b"),
        ("put", 3, "c"),
        ("get", 1, None),
        ("put", 4, "d"),
        ("get", 2, None),
        ("put", 3, "cc"),
        ("put", 5, "e"),
    ]

    for action, key, value in actions:
        if action == "put":
            optimized.put(key, value)
            reference.put(key, value)
        else:
            assert optimized.get(key) == reference.get(key)

    assert optimized.items() == reference.items()


def test_trie_matches_naive_dictionary_prefix_queries() -> None:
    words = ["app", "apple", "apply", "apt", "bat", "batch", ""]
    optimized = Trie(words)
    reference = NaivePrefixDictionary(words)

    for token in ["", "app", "apple", "missing"]:
        assert optimized.search(token) == reference.search(token)

    for prefix in ["a", "ap", "bat", "z", ""]:
        assert optimized.starts_with(prefix) == reference.starts_with(prefix)
        assert optimized.words_with_prefix(prefix) == reference.words_with_prefix(prefix)


def test_union_find_matches_naive_connectivity() -> None:
    optimized = UnionFind(12)
    reference = NaiveDisjointSet(12)

    unions = [(0, 1), (1, 2), (3, 4), (5, 6), (6, 7), (2, 7), (8, 9), (9, 10)]
    for left, right in unions:
        assert optimized.union(left, right) == reference.union(left, right)

    checks = [(0, 7), (3, 5), (8, 10), (10, 11), (4, 4)]
    for left, right in checks:
        assert optimized.connected(left, right) == reference.connected(left, right)


def test_interval_tree_matches_naive_overlap_search() -> None:
    intervals = [(1, 5), (4, 9), (10, 13), (12, 15), (20, 25), (0, 0)]
    optimized = IntervalTree(intervals)
    reference = NaiveIntervalIndex(intervals)

    for query in [(3, 4), (9, 11), (14, 18), (0, 0), (21, 23)]:
        assert sorted(optimized.search_overlaps(query)) == sorted(reference.search_overlaps(query))


def test_interval_tree_large_dataset_overlap() -> None:
    intervals = [(index, index + 10) for index in range(0, 5000, 3)]
    tree = IntervalTree(intervals)
    matches = tree.search_overlaps((1200, 1212))

    assert matches
    assert all(not (end < 1200 or start > 1212) for start, end in matches)


def test_invalid_inputs_raise_clear_errors() -> None:
    try:
        SegmentTreeLazyPropagation(None)
    except ValueError:
        pass
    else:
        raise AssertionError("Segment tree should reject None")

    try:
        DijkstraShortestPaths(2, [(0, 1, -1)])
    except ValueError:
        pass
    else:
        raise AssertionError("Dijkstra should reject negative edges")

    try:
        Trie().insert(None)
    except ValueError:
        pass
    else:
        raise AssertionError("Trie should reject None words")


def test_fenwick_tree_matches_naive_prefix_and_range_queries() -> None:
    values = [3, 1, 4, 1, 5, 9, 2, 6]
    optimized = FenwickTree(values)
    reference = NaivePrefixSumArray(values)

    updates = [(0, 5), (3, -2), (7, 11), (4, -3)]
    for index, delta in updates:
        optimized.add(index, delta)
        reference.add(index, delta)

    for index in range(len(values)):
        assert optimized.prefix_sum(index) == reference.prefix_sum(index)

    assert optimized.range_sum(2, 6) == reference.range_sum(2, 6)


def test_topological_sort_matches_reference_on_dag() -> None:
    edges = [(0, 2), (1, 2), (2, 3), (2, 4), (4, 5)]
    optimized = KahnTopologicalSorter(6, edges)
    reference = NaiveTopologicalSorter(6, edges)

    optimized_order = optimized.sort()
    reference_order = reference.sort()

    assert sorted(optimized_order) == list(range(6))
    assert sorted(reference_order) == list(range(6))
    positions = {node: index for index, node in enumerate(optimized_order)}
    for source, destination in edges:
        assert positions[source] < positions[destination]


def test_topological_sort_detects_cycle() -> None:
    sorter = KahnTopologicalSorter(3, [(0, 1), (1, 2), (2, 0)])
    try:
        sorter.sort()
    except ValueError:
        pass
    else:
        raise AssertionError("topological sort should reject cyclic graphs")


def test_kmp_matches_naive_string_search() -> None:
    text = "ababcabcabababdabababd"
    pattern = "ababd"
    optimized = KMPMatcher()
    reference = NaiveStringMatcher()

    assert optimized.search_all(text, pattern) == reference.search_all(text, pattern)
    assert optimized.search_all("aaaaa", "aa") == [0, 1, 2, 3]
    assert optimized.search_all("abc", "") == [0, 1, 2, 3]


def test_prime_sieve_matches_reference_for_small_limit() -> None:
    optimized = PrimeSieve()
    reference = NaivePrimeChecker()

    assert optimized.primes_up_to(100) == reference.primes_up_to(100)
    assert optimized.is_prime(7919) is True
    assert optimized.is_prime(7920) is False
