---
slug: Streamable-HTTP
title: Streamable HTTP
description: MCP Streamable HTTP 的 Legacy 与 Modern 传输机制、Java 与 Python 代码和 Postman 请求示例
published: 2026-11-26
updated: 2026-12-04
tags:
  - MCP
  - AI
  - Agent
category: MCP
draft: false
---

# 概述

Streamable HTTP 是 MCP 的远程传输方式。客户端把 JSON-RPC 消息逐条 `POST` 到同一个端点，例如 `/mcp`。服务端可以在当次响应里直接返回 JSON，也可以用 SSE（`text/event-stream`）先发送进度等通知，再发送最终结果。无论服务端选择哪种响应，客户端都需要支持两种格式。

| 维度          | Legacy Streamable HTTP                            | Modern Streamable HTTP                             |
| ----------- | ------------------------------------------------- | -------------------------------------------------- |
| 规范版本        | 2025-03-26、2025-06-18、2025-11-25                  | 2026-07-28 起                                       |
| 首次调用        | `initialize` → `notifications/initialized` → 业务请求 | 可直接发业务请求；可选 `server/discover`                      |
| 版本与客户端信息    | 握手时协商；2025-06-18 起后续请求携带版本头                       | 每个请求在 `params._meta` 声明版本、客户端身份和能力，HTTP 头镜像版本及路由字段 |
| 协议会话        | 可选 `Mcp-Session-Id`；可用 `DELETE` 终止服务端会话           | 每次请求独立处理；跨调用状态可通过业务句柄传递                            |
| 独立变更通知流     | 可选 `GET /mcp` SSE                                 | `POST /mcp` 调用 `subscriptions/listen`              |
| SSE 断线续传    | 服务端可实现 `GET` + `Last-Event-ID` 重放                 | 移除 `Last-Event-ID` 重放；关闭请求的 SSE 流表示取消              |
| 服务端向客户端索取输入 | 可在 SSE 流中发送独立的 JSON-RPC 请求                        | 通过多轮往返请求（MRTR）在结果中索取输入，客户端携带补充信息再发请求               |

2024-11-05 的 **HTTP+SSE** 是 Streamable HTTP 的前身。旧客户端先连接 `GET /sse`，从 `endpoint` 事件取得消息投递地址（例如 `/messages?sessionId=…`）。POST 通常只返回 `202 Accepted`，工具结果和进度均通过先前建立的 SSE 流返回。2025-03-26 引入 Streamable HTTP 后，结果可以直接由本次 POST 返回，普通查询也可以只拿一个 JSON 响应。WebSocket 则提供独立的全双工长连接，属于另一种通信模型。[HTTP+SSE 规范](https://modelcontextprotocol.io/specification/2024-11-05/basic/transports)

# Legacy Streamable HTTP（2025-11-25）

客户端先发 `initialize`，在请求体声明支持的版本、能力和客户端信息。收到初始化结果后，用 `result.protocolVersion` 设置后续请求的 `MCP-Protocol-Version`，再发送 `notifications/initialized`。若服务端下发了 `Mcp-Session-Id`，后续每个请求都要携带它。通知或客户端发回的 JSON-RPC 响应被接受后，HTTP 返回空的 `202 Accepted`。[Legacy 生命周期](https://modelcontextprotocol.io/specification/2025-11-25/basic/lifecycle) · [Legacy 传输规范](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports)

```mermaid
sequenceDiagram
    participant C as 客户端
    participant S as Legacy 服务端
    C->>S: POST /mcp · initialize
    S-->>C: 初始化结果，可能分配 Mcp-Session-Id
    C->>S: POST /mcp · notifications/initialized
    S-->>C: 202 Accepted
    C->>S: POST /mcp · tools/call
    S-->>C: JSON 结果或 SSE 响应流
```

服务端可以提供独立的 `GET /mcp` SSE 流。不提供时，`GET` 返回 `405 Method Not Allowed`，工具调用仍可走 POST。支持重放的服务端给 SSE 事件分配 ID 并保存事件。客户端可用 `GET /mcp` 和 `Last-Event-ID` 继续接收原流的消息，即使原流来自 POST。收到带会话 ID 的请求返回 `404` 时，要去掉旧会话 ID 并重新初始化。

## Python 服务端和客户端

在独立的 Python 环境中运行下面的命令安装官方 SDK v1。

```bash
python -m pip install "mcp==1.30.0"
```

将服务端保存为 `legacy_server.py`，运行 `python legacy_server.py`。端点为 `http://127.0.0.1:8000/mcp`。

```python
from mcp.server.fastmcp import FastMCP

mcp = FastMCP(
    "legacy-calculator",
    host="127.0.0.1",
    port=8000,
    stateless_http=False,
    json_response=True,
)


@mcp.tool()
def add(a: int, b: int) -> int:
    """计算两个整数之和。"""
    return a + b


if __name__ == "__main__":
    mcp.run(transport="streamable-http")
```

另开终端，在同一个 Python 环境运行以下客户端（`python legacy_client.py`）。SDK 的 `initialize()` 会完成握手并发出 `notifications/initialized`，传输层维护后续请求所需的头部。

```python
import asyncio

from mcp import ClientSession
from mcp.client.streamable_http import streamable_http_client


async def main() -> None:
    url = "http://127.0.0.1:8000/mcp"
    async with streamable_http_client(url) as (read, write, get_session_id):
        async with ClientSession(read, write) as session:
            init = await session.initialize()
            print("协议版本", init.protocolVersion)
            print("会话 ID", get_session_id())
            tools = await session.list_tools()
            print("可用工具", [tool.name for tool in tools.tools])
            result = await session.call_tool("add", {"a": 1, "b": 2})
            print("工具结果", result.structuredContent)


if __name__ == "__main__":
    asyncio.run(main())
```

## Legacy Java 服务端和客户端

示例使用 **JDK 17+、Spring Boot 3.5.15、Spring AI 1.1.8 和 MCP Java SDK 0.18.3**。

### Maven 配置

使用下面的 `pom.xml` 创建 Maven 项目。服务端和客户端共用这份配置，WebMVC starter 会引入 MCP Java SDK。

```xml
<project xmlns="http://maven.apache.org/POM/4.0.0">
	<modelVersion>4.0.0</modelVersion>
	<parent>
		<groupId>org.springframework.boot</groupId>
		<artifactId>spring-boot-starter-parent</artifactId>
		<version>3.5.15</version>
		<relativePath/>
	</parent>
	<groupId>example.mcp</groupId>
	<artifactId>legacy-calculator</artifactId>
	<version>1.0.0</version>
	<properties>
		<java.version>17</java.version>
	</properties>
	<dependencyManagement>
		<dependencies>
			<dependency>
				<groupId>org.springframework.ai</groupId>
				<artifactId>spring-ai-bom</artifactId>
				<version>1.1.8</version>
				<type>pom</type>
				<scope>import</scope>
			</dependency>
		</dependencies>
	</dependencyManagement>
	<dependencies>
		<dependency>
			<groupId>org.springframework.ai</groupId>
			<artifactId>spring-ai-starter-mcp-server-webmvc</artifactId>
		</dependency>
	</dependencies>
	<build>
		<plugins>
			<plugin>
				<groupId>org.springframework.boot</groupId>
				<artifactId>spring-boot-maven-plugin</artifactId>
				<configuration>
					<mainClass>example.mcp.McpServerApplication</mainClass>
				</configuration>
			</plugin>
			<plugin>
				<groupId>org.codehaus.mojo</groupId>
				<artifactId>exec-maven-plugin</artifactId>
				<version>3.5.0</version>
				<configuration>
					<executable>java</executable>
					<arguments>
						<argument>-classpath</argument>
						<classpath/>
						<argument>example.mcp.McpClientDemo</argument>
					</arguments>
				</configuration>
			</plugin>
		</plugins>
	</build>
</project>
```

### Java 服务端（Spring Boot + Spring AI）

在 `src/main/resources/application.yml` 中指定 Streamable HTTP 协议。

```yaml
server:
  address: 127.0.0.1
  port: 8080
spring:
  ai:
    mcp:
      server:
        name: legacy-java-calculator
        version: 1.0.0
        protocol: STREAMABLE
        streamable-http:
          mcp-endpoint: /mcp
```

将工具类保存为 `src/main/java/example/mcp/CalculatorTools.java`，通过 `@Tool` 暴露方法。

```java
package example.mcp;

import org.springframework.ai.tool.annotation.Tool;
import org.springframework.stereotype.Component;

@Component
public class CalculatorTools {

	@Tool(description = "计算两个数字之和")
	public int add(int a, int b) {
		return a + b;
	}
}
```

将服务端入口保存为 `src/main/java/example/mcp/McpServerApplication.java`，通过 `ToolCallbackProvider` 注册工具回调。

```java
package example.mcp;

import org.springframework.ai.tool.ToolCallbackProvider;
import org.springframework.ai.tool.method.MethodToolCallbackProvider;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.annotation.Bean;

@SpringBootApplication
public class McpServerApplication {

	public static void main(String[] args) {
		SpringApplication.run(McpServerApplication.class, args);
	}

	@Bean
	ToolCallbackProvider mcpTools(CalculatorTools calculatorTools) {
		return MethodToolCallbackProvider.builder()
				.toolObjects(calculatorTools)
				.build();
	}
}
```

浏览器测试页从 `http://localhost:5173` 跨域访问时，可添加 `src/main/java/example/mcp/CorsConfig.java`，暴露 `Mcp-Session-Id` 供前端读取。

```java
package example.mcp;

import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.CorsRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

@Configuration
public class CorsConfig implements WebMvcConfigurer {

	@Override
	public void addCorsMappings(CorsRegistry registry) {
		registry.addMapping("/mcp")
				.allowedOrigins("http://localhost:5173")
				.allowedMethods("GET", "POST", "DELETE", "OPTIONS")
				.allowedHeaders("*")
				.exposedHeaders("Mcp-Session-Id")
				.maxAge(3600);
	}
}
```

上面的 Maven 配置会保留 Java 方法参数名，工具的 `inputSchema` 因此使用 `a` 和 `b`。

在 `pom.xml` 所在目录运行 `mvn spring-boot:run`。启动后，端点为 `http://127.0.0.1:8080/mcp`。Legacy Postman 示例也可使用此地址。把 `protocol` 改为 `STATELESS` 后，同一 SDK 仍使用 Legacy 协议版本和初始化流程，但省略会话 ID。

### Java 客户端（MCP Java SDK）

将客户端入口保存为 `src/main/java/example/mcp/McpClientDemo.java`。

```java
package example.mcp;

import io.modelcontextprotocol.client.McpClient;
import io.modelcontextprotocol.client.transport.HttpClientStreamableHttpTransport;
import io.modelcontextprotocol.spec.McpSchema;

import java.util.Map;

public class McpClientDemo {

	public static void main(String[] args) {
		// 单一端点，默认路径即为 /mcp
		var transport = HttpClientStreamableHttpTransport.builder("http://127.0.0.1:8080")
				.endpoint("/mcp")
				.build();

		var client = McpClient.sync(transport)
				.clientInfo(new McpSchema.Implementation("legacy-java-client", "1.0.0"))
				.build();

		try {
			// SDK 完成 initialize 握手，并维护后续请求的会话头。
			var initialization = client.initialize();
			System.out.println("协议版本 " + initialization.protocolVersion());

			var tools = client.listTools();
			System.out.println("可用工具 " + tools.tools());

			var result = client.callTool(
					new McpSchema.CallToolRequest("add", Map.of("a", 1, "b", 2)));
			System.out.println("工具结果 " + result.content());
		}
		finally {
			client.closeGracefully();
		}
	}
}
```

另开终端，在 `pom.xml` 所在目录运行 `mvn compile exec:exec`。客户端会打印协商后的协议版本、工具列表和 `add(1, 2)` 的结果。

需要鉴权时，可在构造 transport 时设置 HTTP 请求头，例如 `Authorization: Bearer <token>`。

## Legacy Postman 请求

在 Postman 中新建普通 **HTTP Request** 并选择 `POST`。Python 服务端使用 `http://127.0.0.1:8000/mcp`，Java 服务端使用 `http://127.0.0.1:8080/mcp`。在 **Body → raw → JSON** 中逐次粘贴下列请求体，每一步单独发送。四个请求使用相同的 `Content-Type` 和 `Accept` 头。

```http
Content-Type: application/json
Accept: application/json, text/event-stream
```

### 1. 初始化

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "initialize",
  "params": {
    "protocolVersion": "2025-11-25",
    "capabilities": {},
    "clientInfo": {
      "name": "postman-legacy",
      "version": "1.0.0"
    }
  }
}
```

初始化请求不带会话 ID。收到响应后，从 **Headers** 复制实际返回的 `Mcp-Session-Id`，从响应体读取协商后的 `result.protocolVersion`。从第 2 步起，再加入下面的版本头和会话头。

```http
MCP-Protocol-Version: 2025-11-25
Mcp-Session-Id: {{legacySessionId}}
```

`{{legacySessionId}}` 可以换成实际值，也可以保存为 Postman 变量。若服务端未返回会话头，省略这一项。若协商出了另一支持版本，以初始化结果为准。服务端若返回 SSE，从包含初始化结果的 `data:` 事件中读取 JSON-RPC 响应。

### 2. 发送初始化完成通知

```json
{
  "jsonrpc": "2.0",
  "method": "notifications/initialized"
}
```

这是无 `id` 的通知，成功时返回 `202 Accepted`，响应体为空。

### 3. 查看工具列表

```json
{
  "jsonrpc": "2.0",
  "id": 2,
  "method": "tools/list",
  "params": {}
}
```

在返回的 `result.tools` 中可以找到 `add` 及其入参定义。

### 4. 调用 add

```json
{
  "jsonrpc": "2.0",
  "id": 3,
  "method": "tools/call",
  "params": {
    "name": "add",
    "arguments": {
      "a": 1,
      "b": 2
    }
  }
}
```

Python 示例在 `result.structuredContent.result` 返回 `3`，Java 示例可从 SSE 的最终结果中读取 `result.content[0].text`。联调结束后，可向同一 URL 发送带版本和会话头的 `DELETE` 请求，Body 选 **none**，显式结束会话。

# Modern Streamable HTTP（2026-07-28）

已知版本和工具时，第一条请求就可以是 `tools/call`。客户端也可以先调用 `server/discover` 获取服务端支持的版本、能力和身份。服务端必须实现发现方法，调用方可以跳过这一步。每个请求都独立携带 `params._meta` 和 HTTP 路由头，服务端无需以握手或协议会话为前提处理请求。[Modern 传输规范](https://modelcontextprotocol.io/specification/2026-07-28/basic/transports/streamable-http) · [服务发现](https://modelcontextprotocol.io/specification/2026-07-28/server/discover)

| 位置             | 字段                                           | 规则                                                                           |
| -------------- | -------------------------------------------- | ---------------------------------------------------------------------------- |
| HTTP 头         | `MCP-Protocol-Version`                       | 与 `params._meta` 中的 `io.modelcontextprotocol/protocolVersion` 相同             |
| HTTP 头         | `Mcp-Method`                                 | 与 JSON-RPC 的 `method` 相同                                                     |
| HTTP 头         | `Mcp-Name`                                   | `tools/call`、`prompts/get` 对应 `params.name`，`resources/read` 对应 `params.uri` |
| `params._meta` | `io.modelcontextprotocol/clientInfo`         | 客户端名称和版本等信息                                                                  |
| `params._meta` | `io.modelcontextprotocol/clientCapabilities` | 客户端能力；没有需要声明的能力时使用 `{}`                                                      |

Modern 保留两类 SSE 响应。普通工具调用的 SSE 流传输本次请求的进度等通知与最终结果。需要持续接收工具列表或资源变化时，通过 `POST /mcp` 的 `subscriptions/listen` 建立订阅流，断开后重新订阅。需要用户输入时，服务端在结果里返回 `inputRequests` 和 `requestState`，客户端用新的 JSON-RPC `id` 带上 `inputResponses` 和返回的 `requestState` 重发原方法。[订阅规范](https://modelcontextprotocol.io/specification/2026-07-28/basic/patterns/subscriptions) · [MRTR 规范](https://modelcontextprotocol.io/specification/2026-07-28/basic/patterns/mrtr)

```mermaid
sequenceDiagram
    participant C as 客户端
    participant S as Modern 服务端
    opt 需要查询服务端能力
        C->>S: POST /mcp · server/discover，携带元数据
        S-->>C: 支持的版本、能力及服务端信息
    end
    C->>S: POST /mcp · tools/call，携带元数据
    S-->>C: JSON 结果或 SSE 响应流
```

## Python 服务端和客户端

在另一个 Python 环境中运行下面的命令安装官方 SDK v2。

```bash
python -m pip install "mcp==2.2.0"
```

将服务端保存为 `modern_server.py`，运行 `python modern_server.py`。端点为 `http://127.0.0.1:8001/mcp`，可以和 Legacy 示例同时启动。

```python
from mcp.server.mcpserver import Context, MCPServer

mcp = MCPServer("modern-calculator")


@mcp.tool()
async def add(a: int, b: int, ctx: Context) -> int:
    """计算两个整数之和。"""
    await ctx.report_progress(progress=1, total=1)
    return a + b


if __name__ == "__main__":
    mcp.run(
        transport="streamable-http",
        host="127.0.0.1",
        port=8001,
        json_response=True,
    )
```

两个 Python 示例均设置 `json_response=True`，便于在 Postman 中直接查看结果。想查看 SSE 时，可将其改为 `False` 并重启。Legacy 可直接重走初始化流程。Modern 的 `add` 会在收到 `progressToken` 时报告进度，下方 Postman 请求已带这个字段，可在 `data:` 事件中先看到进度，再看到工具结果。SDK v2 的服务端可同时处理两代请求，按请求选择协议；它的 `stateless_http` 选项控制 Legacy 侧的会话行为，Modern 的请求始终独立。[Python SDK 双时代支持](https://py.sdk.modelcontextprotocol.io/run/legacy-clients/) · [Python SDK 迁移指南](https://py.sdk.modelcontextprotocol.io/migration/)

另开终端，在同一个 Python 环境运行以下客户端（`python modern_client.py`）。`mode="2026-07-28"` 固定版本并跳过发现探测，SDK 为每次请求填充 `_meta` 和相应的 HTTP 头。

```python
import asyncio

from mcp import Client


async def main() -> None:
    url = "http://127.0.0.1:8001/mcp"
    async with Client(url, mode="2026-07-28") as client:
        result = await client.call_tool("add", {"a": 1, "b": 2})
        print("工具结果", result.structured_content)


if __name__ == "__main__":
    asyncio.run(main())
```

## Modern Java 服务端和客户端

这个示例使用 **JDK 17+、Spring Boot 4.2.0、Spring AI 2.1.0 和 MCP Java SDK 2.2.0**。服务端用 Spring WebMVC 暴露 `http://127.0.0.1:8002/mcp`，客户端直接使用 SDK 的 Modern API。[Spring AI Modern 服务端](https://docs.spring.io/spring-ai/reference/api/mcp/mcp-modern-server-boot-starter-docs.html) · [MCP Java SDK Modern 客户端](https://java.sdk.modelcontextprotocol.io/v2.2.0/client-modern/)

### Maven 配置

使用下面的 `pom.xml` 创建 Maven 项目。服务端和客户端共用这份配置，WebMVC starter 会引入 MCP Java SDK。

```xml
<project xmlns="http://maven.apache.org/POM/4.0.0">
	<modelVersion>4.0.0</modelVersion>
	<parent>
		<groupId>org.springframework.boot</groupId>
		<artifactId>spring-boot-starter-parent</artifactId>
		<version>4.2.0</version>
		<relativePath/>
	</parent>
	<groupId>example.mcp</groupId>
	<artifactId>modern-calculator</artifactId>
	<version>1.0.0</version>
	<properties>
		<java.version>17</java.version>
	</properties>
	<dependencyManagement>
		<dependencies>
			<dependency>
				<groupId>org.springframework.ai</groupId>
				<artifactId>spring-ai-bom</artifactId>
				<version>2.1.0</version>
				<type>pom</type>
				<scope>import</scope>
			</dependency>
		</dependencies>
	</dependencyManagement>
	<dependencies>
		<dependency>
			<groupId>org.springframework.ai</groupId>
			<artifactId>spring-ai-starter-mcp-server-webmvc</artifactId>
		</dependency>
	</dependencies>
	<build>
		<plugins>
			<plugin>
				<groupId>org.springframework.boot</groupId>
				<artifactId>spring-boot-maven-plugin</artifactId>
				<configuration>
					<mainClass>example.mcp.ModernServerApplication</mainClass>
				</configuration>
			</plugin>
			<plugin>
				<groupId>org.codehaus.mojo</groupId>
				<artifactId>exec-maven-plugin</artifactId>
				<version>3.5.0</version>
				<configuration>
					<executable>java</executable>
					<arguments>
						<argument>-classpath</argument>
						<classpath/>
						<argument>example.mcp.ModernClientDemo</argument>
					</arguments>
				</configuration>
			</plugin>
		</plugins>
	</build>
</project>
```

### 服务端

在 `src/main/resources/application.yml` 中用 `protocol: MODERN` 启用 2026-07-28 版 Streamable HTTP。

```yaml
server:
  address: 127.0.0.1
  port: 8002
spring:
  ai:
    mcp:
      server:
        name: modern-java-calculator
        version: 1.0.0
        protocol: MODERN
        modern:
          mcp-endpoint: /mcp
```

将服务端保存为 `src/main/java/example/mcp/ModernServerApplication.java`。Spring AI 会注册 `@McpTool` 标注的 `add`。带有 `McpSyncNotifier` 参数的工具用 SSE 返回结果，请求附带 `progressToken` 时，客户端还会先收到进度事件。

```java
package example.mcp;

import io.modelcontextprotocol.modern.server.McpSyncNotifier;

import org.springframework.ai.mcp.annotation.McpTool;
import org.springframework.ai.mcp.annotation.McpToolParam;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class ModernServerApplication {
	public static void main(String[] args) {
		SpringApplication.run(ModernServerApplication.class, args);
	}

	@McpTool(name = "add", description = "计算两个整数之和", generateOutputSchema = true)
	public Sum add(
			@McpToolParam(description = "第一个整数", required = true) int a,
			@McpToolParam(description = "第二个整数", required = true) int b,
			McpSyncNotifier notifier) {
		int sum = a + b;
		notifier.progress(1, 1.0, "计算完成");
		return new Sum(sum);
	}

	public record Sum(int result) {
	}
}
```

在项目根目录运行服务端。

```bash
mvn spring-boot:run
```

### 客户端

将客户端保存为 `src/main/java/example/mcp/ModernClientDemo.java`。客户端直接发出 `tools/call`，SDK 注入版本、`_meta`、路由头及进度回调所需的 `progressToken`。

```java
package example.mcp;

import java.util.Map;

import io.modelcontextprotocol.modern.McpSchema.Implementation;
import io.modelcontextprotocol.modern.client.McpClient;
import io.modelcontextprotocol.modern.client.transport.HttpClientMcpTransport;

public class ModernClientDemo {
	public static void main(String[] args) {
		var transport = HttpClientMcpTransport.builder("http://127.0.0.1:8002/mcp").build();
		var client = McpClient.sync(transport)
				.clientInfo(Implementation.builder("modern-java-client", "1.0.0").build())
				.build();

		var result = client.tool("add")
				.arguments(Map.of("a", 1, "b", 2))
				.progress(progress -> System.out.println("进度 " + progress.progress() + "/" + progress.total()))
				.call();

		System.out.println("工具结果 " + result.structuredContent());
	}
}
```

另开终端，在同一项目目录运行客户端。输出先显示进度，再显示 `工具结果 {result=3}`。

```bash
mvn compile exec:exec
```

## Modern Postman 请求

新建普通 **HTTP Request** 并选择 `POST`。Python 服务端使用 `http://127.0.0.1:8001/mcp`，Java 服务端使用 `http://127.0.0.1:8002/mcp`，请求头和请求体通用。Body 选择 **raw → JSON**，并添加下面的公共头。

```http
Content-Type: application/json
Accept: application/json, text/event-stream
MCP-Protocol-Version: 2026-07-28
```

每个请求还要加上对应的 `Mcp-Method`，调用工具时加上 `Mcp-Name`。已知工具名时可直接发送第 3 个请求。

### 1. 发现服务能力（可选）

增加头部 `Mcp-Method: server/discover`。

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "server/discover",
  "params": {
    "_meta": {
      "io.modelcontextprotocol/protocolVersion": "2026-07-28",
      "io.modelcontextprotocol/clientInfo": {
        "name": "postman-modern",
        "version": "1.0.0"
      },
      "io.modelcontextprotocol/clientCapabilities": {}
    }
  }
}
```

响应由 `result.supportedVersions` 和 `result.capabilities` 返回支持的版本与能力。服务端身份位于 `result._meta["io.modelcontextprotocol/serverInfo"]`。

### 2. 查看工具列表（可选）

增加头部 `Mcp-Method: tools/list`。

```json
{
  "jsonrpc": "2.0",
  "id": 2,
  "method": "tools/list",
  "params": {
    "_meta": {
      "io.modelcontextprotocol/protocolVersion": "2026-07-28",
      "io.modelcontextprotocol/clientInfo": {
        "name": "postman-modern",
        "version": "1.0.0"
      },
      "io.modelcontextprotocol/clientCapabilities": {}
    }
  }
}
```

### 3. 调用 add

增加头部 `Mcp-Method: tools/call` 和 `Mcp-Name: add`。

```json
{
  "jsonrpc": "2.0",
  "id": 3,
  "method": "tools/call",
  "params": {
    "name": "add",
    "arguments": {
      "a": 1,
      "b": 2
    },
    "_meta": {
      "progressToken": "postman-add-3",
      "io.modelcontextprotocol/protocolVersion": "2026-07-28",
      "io.modelcontextprotocol/clientInfo": {
        "name": "postman-modern",
        "version": "1.0.0"
      },
      "io.modelcontextprotocol/clientCapabilities": {}
    }
  }
}
```

工具结果同样是 `result.structuredContent.result` 为 `3`。Java 示例从最终的 SSE `data:` 事件读取这个结果。`progressToken` 用于关联可选的 `notifications/progress`，普通调用可省略。如果收到 HTTP `400` 和 JSON-RPC 错误 `-32020`（`HeaderMismatch`），检查版本头、方法头和工具名头是否齐全，并与请求体对应字段一致。

# 版本演进

| 规范版本 | 与 Streamable HTTP 相关的变化 |
| --- | --- |
| 2024-11-05 | 远程传输采用 HTTP+SSE 双端点 |
| 2025-03-26 | 引入 Streamable HTTP，支持单端点、POST 响应流和可选会话 |
| 2025-06-18 | 移除 JSON-RPC 批量请求，要求初始化后的 HTTP 请求携带版本头 |
| 2025-11-25 | Legacy 最后一版，保留握手、可选会话、GET 推送和 SSE 续传 |
| 2026-07-28 | Modern 首版，以每次请求的元数据取代握手和协议会话，变更通知通过 `subscriptions/listen` 交付 |

两个版本的本地服务都应绑定到回环地址，例如 `127.0.0.1`，并按规范校验 `Origin`。远程部署需要鉴权时，按 MCP 授权规范在 `Authorization` 请求头传递访问令牌。

# 参考

- [MCP 传输规范（2025-03-26）](https://modelcontextprotocol.io/specification/2025-03-26/basic/transports)
- [MCP 传输规范（2025-06-18）](https://modelcontextprotocol.io/specification/2025-06-18/basic/transports)
- [MCP 传输规范（2025-11-25）](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports)
- [MCP Streamable HTTP（2026-07-28）](https://modelcontextprotocol.io/specification/2026-07-28/basic/transports/streamable-http)
- [MCP 版本与兼容性](https://modelcontextprotocol.io/specification/2026-07-28/basic/versioning)
- [MCP Java SDK](https://github.com/modelcontextprotocol/java-sdk)
- [Spring AI MCP Server Boot Starter](https://docs.spring.io/spring-ai/reference/1.1/api/mcp/mcp-server-boot-starter-docs.html)
- [MCP Python SDK](https://github.com/modelcontextprotocol/python-sdk)
