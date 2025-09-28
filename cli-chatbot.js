// cli-chatbot.js
const readline = require('readline');
const { DecisionTreeEngine, TreeBuilder } = require('./decision-tree-engine');

class CLIChatbot {
    constructor() {
        this.rl = readline.createInterface({
            input: process.stdin,
            output: process.stdout
        });
        this.sessionId = 'cli-session';
        this.engine = null;
    }

    async initialize() {
        this.engine = new DecisionTreeEngine({
            enableLogging: false, // Disable for clean CLI
            enableAnalytics: true
        });

        // Create a more complex support tree
        const supportTree = {
            name: 'customer_support',
            root: 'greeting',
            nodes: {
                greeting: {
                    type: 'message',
                    message: '🤖 Welcome to CLI Support Bot!\n\nI can help you with:\n• Account issues\n• Technical problems\n• General questions\n\nWhat can I help you with today?',
                    next: 'main_menu'
                },
                main_menu: {
                    type: 'branch',
                    branches: [
                        {
                            condition: { type: 'input_contains', value: 'account' },
                            message: '👤 I\'ll help with your account. What\'s the issue?',
                            next: 'account_issue'
                        },
                        {
                            condition: { type: 'input_contains', value: 'technical' },
                            message: '🔧 Technical support mode activated. Describe your problem:',
                            next: 'technical_issue'
                        },
                        {
                            condition: { type: 'input_contains', value: 'quit' },
                            message: '👋 Thanks for using CLI Support Bot! Goodbye!',
                            next: null
                        }
                    ],
                    defaultMessage: '❓ I didn\'t understand that. Try: "account", "technical", or "quit"',
                    defaultNext: 'main_menu'
                },
                account_issue: {
                    type: 'input',
                    message: '📧 What\'s your email address for account lookup?',
                    variable: 'userEmail',
                    validation: {
                        required: true,
                        pattern: '^[\\w-\\.]+@([\\w-]+\\.)+[\\w-]{2,4}$',
                        patternMessage: '❌ Please enter a valid email address.'
                    },
                    next: 'account_lookup'
                },
                account_lookup: {
                    type: 'action',
                    action: async (input, session) => {
                        // Simulate account lookup
                        await new Promise(resolve => setTimeout(resolve, 1000));
                        
                        const email = session.data.userEmail;
                        return {
                            response: `✅ Found account for ${email}!\n\n📊 Account Status: Active\n💰 Balance: $125.50\n📅 Last Login: Yesterday\n\nIs this what you were looking for?`,
                            data: { accountFound: true }
                        };
                    },
                    message: '🔍 Looking up your account...',
                    next: 'main_menu'
                },
                technical_issue: {
                    type: 'input',
                    message: '🐛 Please describe the technical issue in detail:',
                    variable: 'issueDescription',
                    validation: {
                        required: true,
                        minLength: 10,
                        minLengthMessage: '❌ Please provide more details (at least 10 characters).'
                    },
                    next: 'create_ticket'
                },
                create_ticket: {
                    type: 'action',
                    action: async (input, session) => {
                        const ticketId = 'TICKET-' + Math.random().toString(36).substr(2, 9).toUpperCase();
                        return {
                            response: `🎫 Support ticket created!\n\n🆔 Ticket ID: ${ticketId}\n📝 Issue: ${session.data.issueDescription}\n⏱️ Expected response: 2-4 hours\n\nWe'll email you updates!`,
                            data: { ticketId }
                        };
                    },
                    message: '📝 Creating your support ticket...',
                    next: 'main_menu'
                }
            }
        };

        await this.engine.createTree('customer_support', supportTree);
    }

    async startChat() {
        console.log('🚀 Starting CLI Chatbot...\n');
        
        // Send initial message
        const response = await this.engine.execute(this.sessionId, 'start');
        console.log('\n' + response.response + '\n');

        this.promptUser();
    }

    promptUser() {
        this.rl.question('You: ', async (input) => {
            if (input.toLowerCase() === 'exit' || input.toLowerCase() === 'quit') {
                console.log('\n👋 Goodbye!');
                this.rl.close();
                return;
            }

            try {
                const response = await this.engine.execute(this.sessionId, input);
                console.log('\nBot:', response.response + '\n');

                // Check if conversation ended
                if (!response.metadata.nodeId) {
                    console.log('👋 Conversation ended. Type "exit" to quit or continue chatting!');
                }

                this.promptUser();
            } catch (error) {
                console.log('\n❌ Error:', error.message + '\n');
                this.promptUser();
            }
        });
    }

    async showStats() {
        const analytics = this.engine.analytics.getMetrics();
        const session = this.engine.getSession(this.sessionId);
        
        console.log('\n📊 Chatbot Statistics:');
        console.log('- Messages processed:', analytics.total_conversations || 0);
        console.log('- Current session data:', Object.keys(session?.data || {}).length, 'variables');
        console.log('- Session ID:', this.sessionId);
    }
}

// Run the CLI chatbot
async function main() {
    const bot = new CLIChatbot();
    await bot.initialize();
    await bot.startChat();
}

// Handle Ctrl+C gracefully
process.on('SIGINT', () => {
    console.log('\n\n👋 Chatbot shutting down... Goodbye!');
    process.exit(0);
});

main().catch(console.error);