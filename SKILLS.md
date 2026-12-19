# MCP AI Chatbot Skills

## Overview
The MCP AI Chatbot allows you to interact with your application's tools and MCP servers using natural language.

## Capabilities
- **Memory**: The chatbot maintains conversation history, allowing it to handle multi-step tasks and maintain context.
- **Tool Automation**: It can automatically invoke tools if the prompt is clear and required parameters are present.
- **Parameter Validation**: If a tool requires parameters that you haven't provided, the chatbot will identify the missing parameters and ask you for them.

## Usage Instructions
1. **Multi-step Tasks**: You can combine multiple instructions in one prompt.
   *Example*: "Fetch the ID of the tool named 'Dog API', then create an MCP server named 'MyDogServer' using that tool."
2. **Sequential Interaction**: If a tool call fails because a parameter is missing, simply provide the missing information in your next message.
3. **Tool Listing**: You can ask "What tools do I have?" at any time to get a list of available tools.
4. **Natural Language Queries**: Simply ask the bot to perform actions, e.g., "Delete the MCP server with ID 'mcp-123'."

## Tips for Success
- **Be Explicit**: Providing clear, structured prompts helps the bot accurately map your request to the available tools.
- **Follow-up**: If the bot needs more information, it will ask. Keep the conversation going by answering its questions.
