// simple-test.js - Very basic test to verify engine works
const { DecisionTreeEngine } = require('./decision-tree-engine');

async function simpleTest() {
    console.log('Starting simple test...\n');
    
    // Create engine
    const engine = new DecisionTreeEngine({
        enableLogging: true,
        enableAnalytics: true
    });

    // Create a very simple tree using object notation
    const simpleTree = {
        name: 'simple_greeting',
        root: 'start',
        triggers: {
            keywords: ['hello', 'hi']
        },
        nodes: {
            start: {
                type: 'message',
                message: 'Hello! I am a simple chatbot.',
                next: 'ask_name'
            },
            ask_name: {
                type: 'input',
                message: 'What is your name?',
                variable: 'userName',
                validation: {
                    required: true
                },
                next: 'greet_user'
            },
            greet_user: {
                type: 'message',
                message: 'Hello {{userName}}! Nice to meet you!',
                next: null
            }
        }
    };

    try {
        // Add tree to engine
        await engine.createTree('simple_greeting', simpleTree);
        console.log('✅ Tree created successfully\n');

        // Test conversation
        const sessionId = 'test-session';
        
        console.log('=== Starting Conversation ===');
        
        // Step 1: Initial greeting
        let response = await engine.execute(sessionId, 'hello');
        console.log('Bot:', response.response);
        console.log('Action:', response.action);
        console.log('Next expected: user input\n');
        
        // Step 2: User provides name
        response = await engine.execute(sessionId, 'Alice');
        console.log('Bot:', response.response);
        console.log('Action:', response.action);
        console.log('Conversation completed\n');
        
        // Check final session state
        const session = engine.getSession(sessionId);
        console.log('=== Session Data ===');
        console.log('User name stored:', session.data.userName);
        console.log('Current node:', session.currentNode);
        console.log('Execution path:', session.executionPath);
        
        console.log('\n✅ Test completed successfully!');
        
    } catch (error) {
        console.error('❌ Test failed:', error.message);
        console.error('Full error:', error);
    }
}

simpleTest();
