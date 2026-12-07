---
slug: jgrapht-java-guide
title: JGraphT Java 使用指南｜建图、遍历、最短路径与依赖排序
description: 使用 JGraphT 1.5.3 在 Java 中建图，掌握 BFS、DFS、Dijkstra、Bellman–Ford、拓扑排序、连通分量、最小生成树和 GraphML 读写。
published: 2026-08-30
tags:
  - Java
  - JGraphT
  - 图算法
category: Java
draft: false
---

JGraphT 是一个 Java 图数据结构与算法库。通过 `Graph<V, E>` 接口及配套算法，可以查询前后关系、计算最低成本的路径、检查依赖环和分析网络连通性。

## 安装 JGraphT

以下示例使用 JGraphT **1.5.3**，最低运行环境为 **Java 11**。在 Maven 项目的 `<dependencies>` 下加入 `jgrapht-core` 即可使用图结构和核心算法。需要导入导出时，再加入同版本的 `jgrapht-io`。 [JGraphT 版本说明](https://sourceforge.net/p/jgrapht/news/) · [Maven Central](https://central.sonatype.com/artifact/org.jgrapht/jgrapht-core/1.5.3)

```xml
<dependency>
    <groupId>org.jgrapht</groupId>
    <artifactId>jgrapht-core</artifactId>
    <version>1.5.3</version>
</dependency>
```

```groovy
dependencies {
    implementation 'org.jgrapht:jgrapht-core:1.5.3'
    // 需要 GraphML 等格式的读写时启用
    implementation 'org.jgrapht:jgrapht-io:1.5.3'
}
```

## 根据业务关系选择图类型

权重可以表示距离、耗时或成本。

| 业务约束 | 常用类型 |
| --- | --- |
| 无向、无权，禁止自环和平行边 | `SimpleGraph` |
| 有向、无权，禁止自环和平行边 | `SimpleDirectedGraph` |
| 无向或有向，边带权重，禁止自环和平行边 | `SimpleWeightedGraph` / `SimpleDirectedWeightedGraph` |
| 允许平行边，禁止自环 | `Multigraph` / `DirectedMultigraph` |
| 允许平行边和自环 | `Pseudograph` / `DirectedPseudograph` |
| 任务依赖必须保持无环 | `DirectedAcyclicGraph` |

`Graph<V, E>` 的 `V` 和 `E` 分别是顶点和边的类型。普通边可用 `DefaultEdge`，带权边常用 `DefaultWeightedEdge`。如果用业务对象作顶点或边，存入图后应保持其 `equals` 和 `hashCode` 所用字段稳定。还可以用 `graph.getType()` 查询当前实例是否有向、是否加权及是否允许自环和平行边。 [JGraphT 开发指南](https://jgrapht.org/guide/UserOverview) · [Graph API](https://jgrapht.org/javadoc-1.5.3/org.jgrapht.core/org/jgrapht/Graph.html)

## 建图、查边与删除顶点

![JGraphT 添加顶点和有向边的顺序](./jgrapht-vertex-construction.png)

```java
import org.jgrapht.Graph;
import org.jgrapht.Graphs;
import org.jgrapht.graph.DefaultEdge;
import org.jgrapht.graph.SimpleDirectedGraph;

public class HelloJGraphT {
    public static void main(String[] args) {
        Graph<String, DefaultEdge> graph = new SimpleDirectedGraph<>(DefaultEdge.class);
        graph.addVertex("compile");
        graph.addVertex("test");
        graph.addEdge("compile", "test");

        System.out.println(Graphs.predecessorListOf(graph, "test")); // [compile]
        System.out.println(graph.containsEdge("test", "compile"));  // false
        graph.removeVertex("compile");
        System.out.println(graph.edgeSet().size());                  // 0
    }
}
```

`vertexSet()` 和 `edgeSet()` 用于枚举图。对有向图，可用 `incomingEdgesOf(v)` 和 `outgoingEdgesOf(v)` 分别查询入边和出边，用 `inDegreeOf(v)` 和 `outDegreeOf(v)` 获取数量。删除顶点时会一并移除它的关联边。

在简单图中重复执行 `addEdge(u, v)` 会返回 `null`。需要给新边设置权重时，应先确认创建成功。也可以用 `Graphs.addEdge(graph, u, v, weight)` 同时加边和赋权。

![从 A 到 B 的公交与火车平行边，权重分别为 25 和 12](./jgrapht-parallel-edges.png)

```java
Graph<String, String> routes = GraphTypeBuilder.<String, String>directed()
        .weighted(true)
        .allowingMultipleEdges(true)
        .allowingSelfLoops(false)
        .buildGraph();
routes.addVertex("A");
routes.addVertex("B");
routes.addEdge("A", "B", "bus-101");
routes.addEdge("A", "B", "train-201");
routes.setEdgeWeight("bus-101", 25);
routes.setEdgeWeight("train-201", 12);
System.out.println(routes.getAllEdges("A", "B"));
```

## 遍历与计算最短路径

`BreadthFirstIterator` 按与起点的跳数逐层访问，`DepthFirstIterator` 沿分支深入。对有向图，从指定起点出发沿出边遍历，只访问能到达的顶点。避免在迭代期间修改图，也不要让业务逻辑依赖同层顶点的访问顺序。 [遍历 API](https://jgrapht.org/javadoc-1.5.3/org.jgrapht.core/org/jgrapht/traverse/package-summary.html)

```java
new BreadthFirstIterator<>(graph, "A").forEachRemaining(System.out::println);
new DepthFirstIterator<>(graph, "A").forEachRemaining(System.out::println);
```

| 想优化的目标                  | 选择                        |
| ----------------------- | ------------------------- |
| 从起点到终点经过的边数最少           | `BFSShortestPath`         |
| 总权重最小，边的权重均为非负          | `DijkstraShortestPath`    |
| 总权重最小，允许负权边，起点无法到达任何负权环 | `BellmanFordShortestPath` |

![从 A 到 D 的最低成本路径与最少跳数](./jgrapht-shortest-path.png)

```java
var fromA = new DijkstraShortestPath<>(roads).getPaths("A");
var path = fromA.getPath("D");
if (path == null) {
    System.out.println("unreachable");
} else {
    System.out.println(path.getVertexList()); // [A, C, B, D]
    System.out.println(path.getLength());     // 3 条边
    System.out.println(path.getWeight());     // 4.0
}
```

`getPaths(source)` 适合查询同一起点的多个终点。查询前确认顶点已在图中，已存在但不可达的终点返回 `null`。图的边或权重变化后，应重新计算路径。若使用 Bellman–Ford，起点可达的负权环会触发 `NegativeCycleDetectedException`。 [BFSShortestPath API](https://jgrapht.org/javadoc-1.5.3/org.jgrapht.core/org/jgrapht/alg/shortestpath/BFSShortestPath.html) · [DijkstraShortestPath API](https://jgrapht.org/javadoc-1.5.3/org.jgrapht.core/org/jgrapht/alg/shortestpath/DijkstraShortestPath.html) · [BellmanFordShortestPath API](https://jgrapht.org/javadoc-1.5.3/org.jgrapht.core/org/jgrapht/alg/shortestpath/BellmanFordShortestPath.html)

## 拓扑排序与检测依赖环

按「前置任务 → 后续任务」建图。`TopologicalOrderIterator` 会输出一个满足所有依赖的顺序，可以传入比较器来决定多个任务同时就绪时的取出顺序。下面的 `tasks` 是一个包含 `compile → test → package → deploy` 和 `lint → package` 的 DAG。

```java
List<String> order = new ArrayList<>();
Comparator<String> readyTaskOrder = Comparator.naturalOrder();
new TopologicalOrderIterator<>(tasks, readyTaskOrder).forEachRemaining(order::add);
System.out.println(order); // [compile, lint, test, package, deploy]
```

向 `DirectedAcyclicGraph` 加入 `deploy → compile` 会立即抛出 `GraphCycleProhibitedException`。如果依赖图已经通过允许成环的类型构造，可以先用 `new CycleDetector<>(graph).detectCycles()` 检查，再进行拓扑排序。 [DirectedAcyclicGraph API](https://jgrapht.org/javadoc-1.5.3/org.jgrapht.core/org/jgrapht/graph/DirectedAcyclicGraph.html) · [TopologicalOrderIterator API](https://jgrapht.org/javadoc-1.5.3/org.jgrapht.core/org/jgrapht/traverse/TopologicalOrderIterator.html)

## 找连通分量与最小生成树

`ConnectivityInspector.connectedSets()` 对无向图给出连通分量，对有向图给出忽略方向后的弱连通分量。要找出有向图中任意两点都能沿边互相到达的组，使用 `KosarajuStrongConnectivityInspector.stronglyConnectedSets()`。例如 `A ↔ B → C ↔ D` 有一个弱连通分量，两个强连通分量 `{A, B}` 和 `{C, D}`。对查询之后有变更的图，可以重新创建 inspector，或在相应的可监听图上注册它来维护缓存。 [ConnectivityInspector API](https://jgrapht.org/javadoc-1.5.3/org.jgrapht.core/org/jgrapht/alg/connectivity/ConnectivityInspector.html)

如果目标是用最少的总成本把一个**无向加权网络**连起来，可以运行 Kruskal。

![两个连通分量及 Kruskal 选出的最小生成森林](./jgrapht-minimum-spanning-forest.png)

```java
var tree = new KruskalMinimumSpanningTree<>(network).getSpanningTree();
System.out.println(tree.getEdges());
System.out.println(tree.getWeight());
```

输入图连通时得到最小生成树，输入图不连通时得到最小生成森林。业务上要求一张连通网络时，可先用 `new ConnectivityInspector<>(network).isConnected()` 校验。 [KruskalMinimumSpanningTree API](https://jgrapht.org/javadoc-1.5.3/org.jgrapht.core/org/jgrapht/alg/spanning/KruskalMinimumSpanningTree.html)

## 用 GraphML 导入导出

添加 `org.jgrapht:jgrapht-io:1.5.3` 后，可以用 GraphML 在应用之间交换图。下面将 `original` 写入字符串，再导入类型匹配的空图 `restored`。两者均为 `Graph<String, DefaultWeightedEdge>`，底层使用 `SimpleDirectedWeightedGraph`。

```java
var exporter = new GraphMLExporter<String, DefaultWeightedEdge>(vertex -> vertex);
exporter.setExportEdgeWeights(true);
var xml = new StringWriter();
exporter.exportGraph(original, xml);

var importer = new GraphMLImporter<String, DefaultWeightedEdge>();
importer.setVertexFactory(id -> id);
importer.importGraph(restored, new StringReader(xml.toString()));
```

导出时要保证顶点 ID 唯一，导入目标图的有向性、权重、平行边和自环约束应与文件数据兼容。如果双方约定了自定义权重属性名，导入器和导出器需要使用同一名称。 [GraphML API](https://jgrapht.org/javadoc/org.jgrapht.io/org/jgrapht/nio/graphml/package-summary.html)

