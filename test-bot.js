// test-bot.js
const { DecisionTreeEngine, TreeBuilder } = require('./decision-tree-engine');

async function runBot() {
    // Create engine
    const engine = new DecisionTreeEngine({
        enableLogging: true,
        enableAnalytics: true
    });

    // Create simple greeting tree
    const tree = new TreeBuilder('greeting')
        .setTriggers({ keywords: ['hello', 'hi', 'start'] })
        .message('welcome', 'Hello! What\'s your name?', 'get_name')
        .input('get_name', 'Please tell me your name:', 'userName', {
            required: true,
            minLength: 2
        }, 'greet_user')
        .message('greet_user', 'Nice to meet you, {{userName}}! How can I help you today?', 'main_menu')
        .branch('main_menu', 'I can help with:', [
            {
                condition: { type: 'input_contains', value: 'weather' },
                message: 'Let me get weather info for you!',
                next: null
            },
            {
                condition: { type: 'input_contains', value: 'help' },
                message: 'I\'m here to assist! What do you need help with?',
                next: 'main_menu'
            }
        ], 'I can help with weather or general questions. What interests you?', 'main_menu')
        .build();

    // Add tree to engine
    await engine.createTree('greeting', tree);

    // Simulate conversation
    console.log('=== Chatbot Demo ===\n');
    
    const sessionId = 'demo-user-' + Date.now();
    
    // Start conversation
    let response = await engine.execute(sessionId, 'hello');
    console.log('Bot:', response.response);
    console.log('(Action:', response.action + ')\n');
    
    // User provides name
    response = await engine.execute(sessionId, 'John Smith');
    console.log('Bot:', response.response);
    console.log('(Action:', response.action + ')\n');
    
    // User asks about weather
    response = await engine.execute(sessionId, 'Can you tell me about the weather?');
    console.log('Bot:', response.response);
    console.log('(Action:', response.action + ')\n');

    // Check session data
    const session = engine.getSession(sessionId);
    console.log('Session Data:', JSON.stringify(session.data, null, 2));

    // Get analytics
    const analytics = engine.analytics.getMetrics();
    console.log('\nAnalytics:', analytics);
}

// Run the demo
runBot().catch(console.error);