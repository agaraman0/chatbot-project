const ecommerceTree = {
    name: 'ecommerce_support',
    version: '2.0.0',
    metadata: {
        description: 'Complete e-commerce customer support system',
        author: 'E-commerce Team',
        tags: ['ecommerce', 'support', 'orders', 'returns']
    },
    triggers: {
        keywords: ['help', 'support', 'order', 'return', 'shipping'],
        intents: ['customer_support', 'order_inquiry', 'return_request']
    },
    variables: {
        global: {
            company_name: 'ShopCorp',
            support_hours: '9 AM - 6 PM EST',
            return_policy_days: 30
        }
    },
    root: 'welcome',
    nodes: {
        welcome: {
            type: 'composite',
            components: [
                {
                    type: 'message',
                    message: 'Welcome to {{company_name}} support! I\'m here to help you 24/7.'
                },
                {
                    type: 'condition',
                    condition: async (input, session) => {
                        const hour = new Date().getHours();
                        return hour >= 9 && hour <= 18;
                    },
                    onTrue: 'business_hours_greeting',
                    onFalse: 'after_hours_greeting'
                }
            ],
            next: 'main_menu'
        },
        
        business_hours_greeting: {
            type: 'message',
            message: 'Our support team is currently available for live chat if needed.',
            next: null
        },
        
        after_hours_greeting: {
            type: 'message',
            message: 'Our support hours are {{support_hours}}, but I can help you with most questions right now!',
            next: null
        },
        
        main_menu: {
            type: 'branch',
            message: 'What can I help you with today?',
            branches: [
                {
                    condition: { type: 'input_contains', value: 'order' },
                    message: 'I\'ll help you with your order inquiry.',
                    next: 'order_lookup',
                    action: 'order_inquiry_started'
                },
                {
                    condition: { type: 'input_contains', value: 'return' },
                    message: 'I can assist with returns and refunds.',
                    next: 'return_process',
                    action: 'return_inquiry_started'
                },
                {
                    condition: { type: 'input_contains', value: 'shipping' },
                    message: 'Let me help with shipping information.',
                    next: 'shipping_inquiry',
                    action: 'shipping_inquiry_started'
                },
                {
                    condition: { type: 'input_contains', value: 'product' },
                    message: 'I can help with product questions.',
                    next: 'product_inquiry',
                    action: 'product_inquiry_started'
                },
                {
                    condition: { type: 'input_contains', value: 'account' },
                    message: 'I\'ll assist with your account.',
                    next: 'account_support',
                    action: 'account_inquiry_started'
                }
            ],
            defaultMessage: 'I can help with orders, returns, shipping, products, or account issues. What specific area interests you?',
            defaultNext: 'main_menu'
        },
        
        order_lookup: {
            type: 'input',
            message: 'Please provide your order number (e.g., #12345) or the email address used for the order:',
            variable: 'order_identifier',
            validation: {
                required: true,
                minLength: 3,
                requiredMessage: 'Please provide either an order number or email address.'
            },
            next: 'fetch_order_details'
        },
        
        fetch_order_details: {
            type: 'api',
            url: 'https://api.shopcorp.com/orders/lookup',
            method: 'POST',
            headers: {
                'Authorization': 'Bearer {{api_token}}',
                'Content-Type': 'application/json'
            },
            body: {
                identifier: '{{order_identifier}}',
                lookup_type: 'auto'
            },
            resultVariable: 'order_details',
            successMessage: 'Found your order! Order #{{order_details.number}} placed on {{order_details.date}}.',
            errorMessage: 'I couldn\'t find an order with that information. Please double-check and try again.',
            next: 'order_details_menu',
            errorNext: 'order_lookup'
        },
        
        order_details_menu: {
            type: 'composite',
            components: [
                {
                    type: 'message',
                    message: `Here are your order details:
📦 Order: #{{order_details.number}}
📅 Date: {{order_details.date}}
💰 Total: ${{order_details.total}}
🚚 Status: {{order_details.status}}
📍 Shipping to: {{order_details.shipping_address}}`
                },
                {
                    type: 'branch',
                    message: 'What would you like to do?',
                    branches: [
                        {
                            condition: { type: 'input_contains', value: 'track' },
                            message: 'I\'ll get your tracking information.',
                            next: 'tracking_info'
                        },
                        {
                            condition: { type: 'input_contains', value: 'modify' },
                            message: 'Let me check if we can modify your order.',
                            next: 'modify_order'
                        },
                        {
                            condition: { type: 'input_contains', value: 'cancel' },
                            message: 'I\'ll help you cancel this order.',
                            next: 'cancel_order'
                        }
                    ],
                    defaultMessage: 'I can help you track your order, modify it (if possible), or cancel it. What would you like to do?',
                    defaultNext: 'order_details_menu'
                }
            ],
            next: null
        },
        
        tracking_info: {
            type: 'condition',
            condition: async (input, session) => {
                return session.data.order_details.tracking_number;
            },
            onTrue: 'show_tracking',
            onFalse: 'no_tracking_yet'
        },
        
        show_tracking: {
            type: 'composite',
            components: [
                {
                    type: 'message',
                    message: `📦 Tracking Information:
Tracking #: {{order_details.tracking_number}}
Carrier: {{order_details.carrier}}
Current Status: {{order_details.shipping_status}}
Expected Delivery: {{order_details.estimated_delivery}}`
                },
                {
                    type: 'api',
                    url: 'https://api.shopcorp.com/tracking/{{order_details.tracking_number}}',
                    resultVariable: 'tracking_details',
                    successMessage: 'Latest update: {{tracking_details.latest_update}}',
                    errorMessage: 'Unable to get latest tracking update, but your tracking number is valid.'
                }
            ],
            next: 'anything_else'
        },
        
        no_tracking_yet: {
            type: 'message',
            message: `Your order is being prepared for shipment. Tracking information will be available once it ships.
            
Current status: {{order_details.status}}
Expected ship date: {{order_details.expected_ship_date}}`,
            next: 'anything_else'
        },
        
        modify_order: {
            type: 'condition',
            condition: async (input, session) => {
                const status = session.data.order_details.status.toLowerCase();
                return status === 'pending' || status === 'processing';
            },
            onTrue: 'order_modification_options',
            onFalse: 'cannot_modify_order'
        },
        
        order_modification_options: {
            type: 'message',
            message: `Your order can still be modified! Here's what you can change:
            
- Shipping address
- Payment method
- Add items (if available)

Please contact our support team at support@shopcorp.com or call 1-800-SHOP-NOW to make changes.`,
            next: 'anything_else'
        },
        
        cannot_modify_order: {
            type: 'message',
            message: `Unfortunately, your order (Status: {{order_details.status}}) can no longer be modified as it's already being processed or shipped.
            
If you need to make changes, you may need to:
1. Wait to receive the order
2. Return items you don't want
3. Place a new order for additional items`,
            next: 'anything_else'
        },
        
        cancel_order: {
            type: 'condition',
            condition: async (input, session) => {
                const status = session.data.order_details.status.toLowerCase();
                return status === 'pending' || status === 'processing';
            },
            onTrue: 'confirm_cancellation',
            onFalse: 'cannot_cancel_order'
        },
        
        confirm_cancellation: {
            type: 'input',
            message: `⚠️ Are you sure you want to cancel order #{{order_details.number}}?
            
This will:
- Cancel your order of {{order_details.item_count}} items
- Refund ${{order_details.total}} to your original payment method
- Process refund within 3-5 business days

Type "YES" to confirm cancellation or "NO" to keep your order:`,
            variable: 'cancellation_confirmed',
            validation: {
                required: true,
                pattern: '^(yes|no),
                patternMessage: 'Please type YES to confirm or NO to cancel.'
            },
            next: 'process_cancellation'
        },
        
        process_cancellation: {
            type: 'condition',
            condition: async (input, session) => {
                return session.data.cancellation_confirmed.toLowerCase() === 'yes';
            },
            onTrue: 'execute_cancellation',
            onFalse: 'cancellation_aborted'
        },
        
        execute_cancellation: {
            type: 'api',
            url: 'https://api.shopcorp.com/orders/{{order_details.number}}/cancel',
            method: 'POST',
            headers: {
                'Authorization': 'Bearer {{api_token}}'
            },
            body: {
                reason: 'customer_requested',
                session_id: '{{session.id}}'
            },
            successMessage: `✅ Your order has been successfully cancelled!
            
- Cancellation ID: {{cancellation_id}}
- Refund amount: ${{order_details.total}}
- Refund method: {{order_details.payment_method}}
- Expected refund: 3-5 business days

You'll receive a confirmation email shortly.`,
            errorMessage: 'There was an issue cancelling your order. Please contact customer service for assistance.',
            next: 'anything_else',
            errorNext: 'contact_support'
        },
        
        cancellation_aborted: {
            type: 'message',
            message: 'No problem! Your order #{{order_details.number}} will continue processing as normal.',
            next: 'anything_else'
        },
        
        cannot_cancel_order: {
            type: 'message',
            message: `Unfortunately, order #{{order_details.number}} (Status: {{order_details.status}}) cannot be cancelled as it's already shipped or completed.
            
If you need to return items, I can help you start a return process instead.`,
            next: 'offer_return'
        },
        
        offer_return: {
            type: 'branch',
            message: 'Would you like me to help you start a return for this order?',
            branches: [
                {
                    condition: { type: 'input_contains', value: 'yes' },
                    message: 'Great! I\'ll help you start the return process.',
                    next: 'return_process'
                }
            ],
            defaultMessage: 'No problem! Is there anything else I can help you with?',
            defaultNext: 'anything_else'
        },
        
        return_process: {
            type: 'message',
            message: `I can help you return items within {{return_policy_days}} days of delivery.
            
You can return items if they are:
✅ Unworn/unused with original tags
✅ In original packaging
✅ Not personalized or custom items`,
            next: 'return_reason'
        },
        
        return_reason: {
            type: 'branch',
            message: 'What\'s the reason for your return?',
            branches: [
                {
                    condition: { type: 'input_contains', value: 'defective' },
                    message: 'I\'m sorry the item was defective. We\'ll make this right!',
                    next: 'defective_return',
                    data: { return_type: 'defective' }
                },
                {
                    condition: { type: 'input_contains', value: 'wrong' },
                    message: 'I apologize for the mix-up with your order.',
                    next: 'wrong_item_return',
                    data: { return_type: 'wrong_item' }
                },
                {
                    condition: { type: 'input_contains', value: 'size' },
                    message: 'No problem! Size exchanges are common.',
                    next: 'size_exchange',
                    data: { return_type: 'size_issue' }
                },
                {
                    condition: { type: 'input_contains', value: 'changed mind' },
                    message: 'That\'s perfectly fine! We offer hassle-free returns.',
                    next: 'standard_return',
                    data: { return_type: 'changed_mind' }
                }
            ],
            defaultMessage: 'Could you be more specific? Common reasons include: defective item, wrong item sent, size issue, or simply changed your mind.',
            defaultNext: 'return_reason'
        },
        
        defective_return: {
            type: 'composite',
            components: [
                {
                    type: 'message',
                    message: 'For defective items, we offer:'
                },
                {
                    type: 'message',
                    message: `• Free return shipping
- Full refund or replacement
- Expedited processing
- No restocking fees`
                },
                {
                    type: 'input',
                    message: 'Could you briefly describe the defect? (This helps us improve our quality control)',
                    variable: 'defect_description',
                    validation: {
                        required: true,
                        minLength: 10
                    }
                }
            ],
            next: 'create_return_label'
        },
        
        size_exchange: {
            type: 'input',
            message: 'What size do you need instead? (We\'ll check availability)',
            variable: 'new_size',
            validation: {
                required: true
            },
            next: 'check_size_availability'
        },
        
        check_size_availability: {
            type: 'api',
            url: 'https://api.shopcorp.com/inventory/check',
            method: 'POST',
            body: {
                product_id: '{{order_details.items[0].product_id}}',
                size: '{{new_size}}'
            },
            resultVariable: 'size_availability',
            successMessage: 'Great news! Size {{new_size}} is in stock. I\'ll set up an exchange for you.',
            errorMessage: 'Unfortunately, size {{new_size}} is currently out of stock.',
            next: 'process_size_exchange',
            errorNext: 'size_unavailable'
        },
        
        size_unavailable: {
            type: 'branch',
            message: 'Since your preferred size isn\'t available, would you like to:\n1. Get a full refund\n2. Choose a different size\n3. Be notified when it\'s back in stock',
            branches: [
                {
                    condition: { type: 'input_contains', value: 'refund' },
                    message: 'I\'ll process a full refund for you.',
                    next: 'standard_return'
                },
                {
                    condition: { type: 'input_contains', value: 'different' },
                    message: 'What other size would you like to try?',
                    next: 'size_exchange'
                },
                {
                    condition: { type: 'input_contains', value: 'notify' },
                    message: 'I\'ll sign you up for restock notifications.',
                    next: 'restock_notification'
                }
            ],
            defaultMessage: 'Please choose: refund, different size, or restock notification.',
            defaultNext: 'size_unavailable'
        },
        
        create_return_label: {
            type: 'api',
            url: 'https://api.shopcorp.com/returns/create',
            method: 'POST',
            body: {
                order_number: '{{order_details.number}}',
                return_type: '{{return_type}}',
                reason: '{{defect_description}}',
                customer_email: '{{order_details.email}}'
            },
            resultVariable: 'return_info',
            successMessage: `✅ Return authorized! Here's your return information:
            
- Return ID: {{return_info.return_id}}
- Prepaid shipping label sent to your email
- Drop off at any {{return_info.carrier}} location
- Estimated refund: 3-5 days after we receive your return

Check your email for the return label and complete instructions.`,
            errorMessage: 'There was an issue creating your return. Please contact customer service.',
            next: 'anything_else',
            errorNext: 'contact_support'
        },
        
        anything_else: {
            type: 'branch',
            message: 'Is there anything else I can help you with today?',
            branches: [
                {
                    condition: { type: 'input_contains', value: 'no' },
                    message: 'Perfect! Thanks for choosing {{company_name}}. Have a great day!',
                    next: null,
                    action: 'conversation_completed'
                }
            ],
            defaultMessage: 'What else can I help you with?',
            defaultNext: 'main_menu'
        },
        
        contact_support: {
            type: 'message',
            message: `I apologize that I couldn't resolve this automatically. Please contact our support team:
            
📞 Phone: 1-800-SHOP-NOW ({{support_hours}})
📧 Email: support@shopcorp.com
💬 Live Chat: Available on our website during business hours
🎫 Support Ticket: Created automatically with reference #{{session.id}}

Our team will follow up within 24 hours.`,
            next: 'anything_else'
        }
    }
};

// Create and use the e-commerce engine
async function createEcommerceBot() {
    const engine = new DecisionTreeEngine({
        enableLogging: true,
        enableAnalytics: true
    });
    
    // Add custom middleware for order lookup
    engine.addMiddleware('preprocess', async (input, session, context) => {
        // Extract order numbers from input
        const orderMatch = input.match(/#?(\d{5,})/);
        if (orderMatch) {
            context.extractedOrderNumber = orderMatch[1];
        }
        return input;
    });
    
    await engine.createTree('ecommerce_support', ecommerceTree);
    
    return engine;
}