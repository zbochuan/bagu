---
card_id: algo.course_schedule
slug: course-schedule
type: leetcode
title: Course Schedule (Topological Cycle Detection)
domain: algorithms
difficulty: medium
tags: [graph, topological-sort, bfs, cycle-detection, "hot-100", "lc-207", "图论", "课程表", "course-schedule", "depth-first-search", "breadth-first-search", "graph", "topological-sort", "directed-acyclic-graph"]
content_revision: 2
rubric_revision: 1
source: seed
skill_ids:
  - algo.graph_topo
  - python.collections
task_key: algo.course_schedule
entrypoint: can_finish
time_budget_min: 18
cheatsheet_refs:
  - cheatsheets/python-collections-algo.md
starter_code: |
  from collections import deque

  def can_finish(num_courses, prerequisites):
      """Return True iff all courses can be finished given [course, prereq] pairs."""
      # TODO: Use Kahn's BFS topological sort or 3-color DFS
      raise NotImplementedError
solution_code: |
  from collections import deque

  def can_finish(num_courses, prerequisites):
      adj = [[] for _ in range(num_courses)]
      indegree = [0] * num_courses
      for course, prereq in prerequisites:
          adj[prereq].append(course)
          indegree[course] += 1
      queue = deque(i for i in range(num_courses) if indegree[i] == 0)
      visited = 0
      while queue:
          node = queue.popleft()
          visited += 1
          for nxt in adj[node]:
              indegree[nxt] -= 1
              if indegree[nxt] == 0:
                  queue.append(nxt)
      return visited == num_courses
fixtures:
  - id: cs_dag_simple
    name: Simple linear chain (DAG)
    kwargs:
      num_courses: 2
      prerequisites: [[1, 0]]
    expected: true
    comparator_id: exact_equal
  - id: cs_cycle_two
    name: 2-node dependency cycle
    kwargs:
      num_courses: 2
      prerequisites: [[1, 0], [0, 1]]
    expected: false
    comparator_id: exact_equal
  - id: cs_diamond_dag
    name: Diamond DAG with disconnected node
    kwargs:
      num_courses: 5
      prerequisites: [[1, 0], [2, 0], [3, 1], [3, 2]]
    expected: true
    comparator_id: exact_equal
  - id: cs_cycle_three
    name: 3-node cycle inside larger graph
    kwargs:
      num_courses: 5
      prerequisites: [[1, 0], [2, 1], [3, 2], [1, 3]]
    expected: false
    comparator_id: exact_equal
rubric:
  - id: graph_build
    skill_id: algo.graph_topo
    required: true
    title: Directed graph and indegree construction
    criteria:
      - Build adjacency list in prereq -> course order and track indegree counts accurately.
  - id: cycle_detection
    skill_id: python.collections
    required: true
    title: Cycle detection via Kahn's BFS
    criteria:
      - Pop zero-indegree nodes with collections.deque and check visited == num_courses in O(V+E).
follow_up_prompts:
  - Compare Kahn's BFS vs 3-color DFS (unvisited/visiting/visited) for cycle detection and recursion-depth risk.
hints:
  - tier: intuition
    content: A directed graph can be finished iff it has no cycle. Repeatedly peel off nodes with zero remaining prerequisites.
  - tier: key_api
    content: collections.deque for O(1) popleft().
  - tier: pseudocode
    content: |
      build adj[prereq].append(course), indegree[course] += 1
      q = deque of nodes with indegree == 0
      while q: pop u, visited += 1, decrement neighbors, enqueue if 0
      return visited == num_courses
---

# Course Schedule (Topological Cycle Detection)

There are `num_courses` courses labeled `0 .. num_courses - 1`. Each entry `[course, prereq]` in `prerequisites` means you must take `prereq` before `course`.

Return `True` if it is possible to finish all courses, otherwise `False`.
