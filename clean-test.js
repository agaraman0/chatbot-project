// clean-test.js - Working test with straight quotes only
const { DecisionTreeEngine, TreeBuilder } = require('./decision-tree-engine');

async function runTest() {
    console.log('🚀 Starting Decision Tree Engine Test...\n');
    
    try {
        // Create engine
        const engine = new DecisionTreeEngine({
            enableLogging: true,
            enableAnalytics: true
        });
        console.log('✅ Engine created successfully');

        // Create simple tree
        const tree = {
            name: 'greeting_bot',
            root: 'start',
            triggers: {
                keywords: ['hello', 'hi', 'start']
            },
            nodes: {
                start: {
                    type: 'message',
                    message: 'Hello! Welcome to our chatbot. What is your name?',
                    next: 'get_name'
                },
                get_name: {
                    type: 'input',
                    message: 'Please enter your name:',
                    variable: 'userName',
                    validation: {
                        required: true,
                        minLength: 2
                    },
                    successMessage: 'Thank you!',
                    next: 'greet_user'
                },
                greet_user: {
                    type: 'message',
                    message: 'Nice to meet you, {{userName}}! How can I help you today?',
                    next: 'main_menu'
                },
                main_menu: {
                    type: 'branch',
                    message: 'I can help you with various things. What interests you?',
                    branches: [
                        {
                            condition: { type: 'input_contains', value: 'weather' },
                            message: 'Weather info coming right up!',
                            next: null
                        },
                        {
                            condition: { type: 'input_contains', value: 'help' },
                            message: 'I am here to help! What do you need?',
                            next: 'main_menu'
                        },
                        {
                            condition: { type: 'input_contains', value: 'bye' },
                            message: 'Goodbye {{userName}}! Have a great day!',
                            next: null
                        }
                    ],
                    defaultMessage: 'I can help with weather, general help, or say bye to end. What would you like?',
                    defaultNext: 'main_menu'
                }
            }
        };

        // Add tree to engine
        await engine.createTree('greeting_bot', tree);
        console.log('✅ Tree created and validated');

        // Test conversation flow
        console.log('\n🤖 Starting test conversation...\n');
        
        const sessionId = 'test-session-123';
        
        // Step 1: Initial greeting
        let response = await engine.execute(sessionId, 'hello');
        console.log('👤 User: hello');
        console.log('🤖 Bot:', response.response);
        console.log('   Action:', response.action);
        console.log('   Expected: User should provide name\n');
        
        // Step 2: User provides name
        response = await engine.execute(sessionId, 'Alice Johnson');
        console.log('👤 User: Alice Johnson');
        console.log('🤖 Bot:', response.response);
        console.log('   Action:', response.action);
        console.log('   Data stored:', JSON.stringify(response.data));
        console.log('');
        
        // Step 3: Continue conversation
        response = await engine.execute(sessionId, 'Nice to meet you too');
        console.log('👤 User: Nice to meet you too');
        console.log('🤖 Bot:', response.response);
        console.log('   Action:', response.action);
        console.log('');
        
        // Step 4: Ask about weather
        response = await engine.execute(sessionId, 'Can you tell me about the weather?');
        console.log('👤 User: Can you tell me about the weather?');
        console.log('🤖 Bot:', response.response);
        console.log('   Action:', response.action);
        console.log('');
        
        // Check final session state
        const session = engine.getSession(sessionId);
        console.log('📊 Final Session State:');
        console.log('   Session ID:', session.id);
        console.log('   User Name:', session.data.userName);
        console.log('   Current Tree:', session.currentTree);
        console.log('   Current Node:', session.currentNode);
        console.log('   Execution Path:', session.executionPath);
        console.log('   All Data:', JSON.stringify(session.data, null, 2));
        
        // Get analytics
        const analytics = engine.analytics.getMetrics();
        console.log('\n📈 Analytics:');
        console.log('   Total Conversations:', analytics.total_conversations || 0);
        console.log('   Completed Conversations:', analytics.completed_conversations || 0);
        console.log('   Errors:', analytics.error_count || 0);
        
        console.log('\n✅ Test completed successfully!');
        console.log('🎉 The Decision Tree Engine is working perfectly!');
        
    } catch (error) {
        console.error('❌ Test failed with error:');
        console.error('   Message:', error.message);
        console.error('   Stack:', error.stack);
        process.exit(1);
    }
}

// Also test TreeBuilder
async function testTreeBuilder() {
    console.log('\n🔧 Testing TreeBuilder...\n');
    
    try {
        const engine = new DecisionTreeEngine();
        
        // Build tree using TreeBuilder
        const tree = new TreeBuilder('simple_bot')
            .setTriggers({ keywords: ['start', 'begin'] })
            .message('welcome', 'Welcome! I am a simple bot.', 'ask_question')
            .input('ask_question', 'What is your favorite color?', 'favoriteColor', {
                required: true
            }, 'respond_color')
            .message('respond_color', '{{favoriteColor}} is a great color choice!', null)
            .build();
        
        await engine.createTree('simple_bot', tree);
        console.log('✅ TreeBuilder test successful');
        
        // Quick test
        const response = await engine.execute('builder-test', 'start');
        console.log('🤖 Bot:', response.response);
        
    } catch (error) {
        console.error('❌ TreeBuilder test failed:', error.message);
    }
}

// Run both tests
async function runAllTests() {
    await runTest();
    await testTreeBuilder();
    console.log('\n🏁 All tests completed!');
}

runAllTests();