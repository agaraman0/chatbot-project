/**
 * Decision Tree Engine
 * A comprehensive engine for creating, managing, and executing decision trees
 * for chatbots and conversational AI systems.
 * 
 * @version 2.0.0
 * @author Chatbot Framework Team
 */

class DecisionTreeEngine {
    constructor(config = {}) {
        this.trees = new Map();
        this.sessions = new Map();
        this.middleware = [];
        this.plugins = new Map();
        this.config = {
            sessionTimeout: 1800000, // 30 minutes
            maxRetries: 3,
            enableLogging: true,
            enableAnalytics: true,
            defaultLanguage: 'en',
            ...config
        };
        this.analytics = new AnalyticsEngine(this.config);
        this.validator = new TreeValidator();
        this.eventBus = new EventBus();
        
        // Initialize core plugins
        this.initializeCorePlugins();
    }

    /**
     * Create a new decision tree
     * @param {string} name - Unique tree identifier
     * @param {Object} treeDefinition - Tree structure and configuration
     * @returns {Promise<boolean>} Success status
     */
    async createTree(name, treeDefinition) {
        try {
            // Validate tree structure
            const validationResult = await this.validator.validate(treeDefinition);
            if (!validationResult.isValid) {
                throw new Error(`Tree validation failed: ${validationResult.errors.join(', ')}`);
            }

            // Process and optimize tree
            const processedTree = await this.processTree(treeDefinition);
            
            // Store tree
            this.trees.set(name, {
                ...processedTree,
                name,
                createdAt: new Date(),
                version: treeDefinition.version || '1.0.0',
                metadata: treeDefinition.metadata || {}
            });

            this.eventBus.emit('tree.created', { name, tree: processedTree });
            return true;
        } catch (error) {
            this.log('error', `Failed to create tree ${name}:`, error);
            throw error;
        }
    }

    /**
     * Execute a conversation turn
     * @param {string} sessionId - Unique session identifier
     * @param {string} input - User input
     * @param {Object} context - Additional context data
     * @returns {Promise<Object>} Response object
     */
    async execute(sessionId, input, context = {}) {
        try {
            const session = this.getOrCreateSession(sessionId);
            
            // Apply middleware
            const processedInput = await this.applyMiddleware('preprocess', input, session, context);
            
            // Determine active tree
            const activeTree = await this.determineActiveTree(session, processedInput, context);
            if (!activeTree) {
                return this.handleNoTreeFound(session, processedInput);
            }

            // Execute tree traversal
            const result = await this.traverseTree(activeTree, session, processedInput, context);
            
            // Apply post-processing middleware
            const finalResult = await this.applyMiddleware('postprocess', result, session, context);
            
            // Update session
            this.updateSession(session, finalResult);
            
            // Analytics tracking
            this.analytics.track('conversation.turn', {
                sessionId,
                treeName: activeTree.name,
                input: processedInput,
                response: finalResult,
                timestamp: new Date()
            });

            return finalResult;
        } catch (error) {
            this.log('error', `Execution failed for session ${sessionId}:`, error);
            return this.handleError(sessionId, error);
        }
    }

    /**
     * Process tree definition and optimize for execution
     */
    async processTree(treeDefinition) {
        const processed = { ...treeDefinition };
        
        // Compile conditions for better performance
        if (processed.nodes) {
            for (const [nodeId, node] of Object.entries(processed.nodes)) {
                if (node.conditions) {
                    processed.nodes[nodeId].compiledConditions = 
                        await this.compileConditions(node.conditions);
                }
            }
        }
        
        // Build execution graph
        processed.executionGraph = this.buildExecutionGraph(processed);
        
        return processed;
    }

    /**
     * Traverse decision tree based on current session state
     */
    async traverseTree(tree, session, input, context) {
        const startNode = session.currentNode || tree.root;
        let currentNodeId = startNode;
        const executionPath = [];
        let maxIterations = 100; // Prevent infinite loops
        
        while (currentNodeId && maxIterations > 0) {
            const node = tree.nodes[currentNodeId];
            if (!node) {
                throw new Error(`Node '${currentNodeId}' not found in tree '${tree.name}'`);
            }

            executionPath.push(currentNodeId);
            
            try {
                const nodeResult = await this.executeNode(node, input, session, context, tree);
                
                // If node returns a response, we're done
                if (nodeResult.response || nodeResult.action === 'end') {
                    session.currentNode = nodeResult.nextNode;
                    session.executionPath = executionPath;
                    
                    return {
                        response: nodeResult.response,
                        action: nodeResult.action || 'continue',
                        data: nodeResult.data || {},
                        metadata: {
                            nodeId: currentNodeId,
                            executionPath,
                            treeName: tree.name
                        }
                    };
                }
                
                // Continue to next node
                currentNodeId = nodeResult.nextNode;
                maxIterations--;
                
            } catch (nodeError) {
                this.log('error', `Node execution failed:`, nodeError);
                return this.handleNodeError(nodeError, currentNodeId, session);
            }
        }
        
        // If we exit the loop, something went wrong
        throw new Error(`Tree execution exceeded maximum iterations or reached dead end`);
    }

    /**
     * Execute individual node based on its type
     */
    async executeNode(node, input, session, context, tree) {
        const nodeType = node.type || 'message';
        const executor = this.getNodeExecutor(nodeType);
        
        if (!executor) {
            throw new Error(`Unknown node type: ${nodeType}`);
        }
        
        // Create node execution context
        const nodeContext = {
            node,
            input,
            session,
            context,
            tree,
            engine: this
        };
        
        return await executor.execute(nodeContext);
    }

    /**
     * Get node executor for specific node type
     */
    getNodeExecutor(nodeType) {
        return this.plugins.get(`node.${nodeType}`);
    }

    /**
     * Initialize core node type plugins
     */
    initializeCorePlugins() {
        // Message node
        this.registerPlugin('node.message', new MessageNodeExecutor());
        
        // Condition node
        this.registerPlugin('node.condition', new ConditionNodeExecutor());
        
        // Input node
        this.registerPlugin('node.input', new InputNodeExecutor());
        
        // Action node
        this.registerPlugin('node.action', new ActionNodeExecutor());
        
        // Branch node
        this.registerPlugin('node.branch', new BranchNodeExecutor());
        
        // API node
        this.registerPlugin('node.api', new ApiNodeExecutor());
        
        // Composite node
        this.registerPlugin('node.composite', new CompositeNodeExecutor());
        
        // Loop node
        this.registerPlugin('node.loop', new LoopNodeExecutor());
        
        // Switch node
        this.registerPlugin('node.switch', new SwitchNodeExecutor());
        
        // Plugin node (for custom extensions)
        this.registerPlugin('node.plugin', new PluginNodeExecutor());
    }

    /**
     * Register a plugin
     */
    registerPlugin(name, plugin) {
        this.plugins.set(name, plugin);
        this.eventBus.emit('plugin.registered', { name, plugin });
    }

    /**
     * Session management
     */
    getOrCreateSession(sessionId) {
        if (!this.sessions.has(sessionId)) {
            this.sessions.set(sessionId, {
                id: sessionId,
                createdAt: new Date(),
                lastActivity: new Date(),
                data: {},
                currentNode: null,
                currentTree: null,
                executionPath: [],
                retryCount: 0
            });
        }
        
        const session = this.sessions.get(sessionId);
        session.lastActivity = new Date();
        return session;
    }

    updateSession(session, result) {
        session.lastActivity = new Date();
        if (result.sessionData) {
            Object.assign(session.data, result.sessionData);
        }
    }

        // Add this method to your DecisionTreeEngine class, right after the updateSession method

    /**
     * Get existing session without creating new one
     * @param {string} sessionId - Session identifier
     * @returns {Object|null} Session object or null if not found
     */
    getSession(sessionId) {
        return this.sessions.get(sessionId) || null;
    }

    /**
     * Clear/delete a session
     * @param {string} sessionId - Session identifier
     */
    clearSession(sessionId) {
        this.sessions.delete(sessionId);
    }

    /**
     * Get all active sessions (useful for debugging/monitoring)
     * @returns {Array} Array of session summaries
     */
    getAllSessions() {
        return Array.from(this.sessions.entries()).map(([id, session]) => ({
            id,
            createdAt: session.createdAt,
            lastActivity: session.lastActivity,
            currentTree: session.currentTree,
            currentNode: session.currentNode,
            dataKeys: Object.keys(session.data)
        }));
    }

    /**
     * Reset session to specific tree/node
     * @param {string} sessionId - Session identifier  
     * @param {string} treeName - Tree name
     * @param {string} nodeId - Node ID to reset to
     */
    resetToNode(sessionId, treeName, nodeId) {
        const session = this.getOrCreateSession(sessionId);
        session.currentTree = treeName;
        session.currentNode = nodeId;
        session.executionPath = [];
    }

    /**
     * Middleware system
     */
    addMiddleware(phase, middleware) {
        if (!this.middleware[phase]) {
            this.middleware[phase] = [];
        }
        this.middleware[phase].push(middleware);
    }

    async applyMiddleware(phase, data, session, context) {
        if (!this.middleware[phase]) return data;
        
        let result = data;
        for (const middleware of this.middleware[phase]) {
            result = await middleware(result, session, context);
        }
        return result;
    }

    /**
     * Utility methods
     */
    log(level, message, ...args) {
        if (this.config.enableLogging) {
            console[level](`[DecisionTreeEngine] ${message}`, ...args);
        }
    }

    async determineActiveTree(session, input, context) {
        // Implementation for tree determination logic
        if (session.currentTree) {
            return this.trees.get(session.currentTree);
        }
        
        // Find matching tree based on triggers
        for (const [name, tree] of this.trees) {
            if (tree.triggers && this.matchesTriggers(tree.triggers, input, context)) {
                session.currentTree = name;
                return tree;
            }
        }
        
        return null;
    }

    matchesTriggers(triggers, input, context) {
        if (triggers.keywords) {
            const inputLower = input.toLowerCase();
            return triggers.keywords.some(keyword => inputLower.includes(keyword.toLowerCase()));
        }
        return false;
    }

    buildExecutionGraph(tree) {
        // Build directed graph of node connections for optimization
        const graph = {};
        for (const [nodeId, node] of Object.entries(tree.nodes)) {
            graph[nodeId] = this.getNodeConnections(node);
        }
        return graph;
    }

    getNodeConnections(node) {
        const connections = [];
        if (node.next) connections.push(node.next);
        if (node.onTrue) connections.push(node.onTrue);
        if (node.onFalse) connections.push(node.onFalse);
        if (node.branches) {
            node.branches.forEach(branch => {
                if (branch.next) connections.push(branch.next);
            });
        }
        return connections;
    }

    async compileConditions(conditions) {
        // Compile conditions into more efficient executable form
        return conditions; // Simplified for this example
    }

    handleError(sessionId, error) {
        return {
            response: "I apologize, but I encountered an error. Please try again.",
            action: 'error',
            error: error.message,
            metadata: { sessionId, timestamp: new Date() }
        };
    }
}

/**
 * Node Executors - Handle specific node types
 */

class BaseNodeExecutor {
    async execute(context) {
        throw new Error('Execute method must be implemented by subclass');
    }

    interpolateString(str, session) {
        if (!str) return str;
        return str.replace(/\{\{([^}]+)\}\}/g, (match, key) => {
            return this.getSessionValue(session, key) || match;
        });
    }

    getSessionValue(session, key) {
        const keys = key.split('.');
        let value = session.data;
        for (const k of keys) {
            value = value?.[k];
        }
        return value;
    }
}

class MessageNodeExecutor extends BaseNodeExecutor {
    async execute({ node, session }) {
        const message = this.interpolateString(node.message || node.text, session);
        
        return {
            response: message,
            action: node.action || 'message',
            nextNode: node.next,
            data: node.data || {}
        };
    }
}

class ConditionNodeExecutor extends BaseNodeExecutor {
    async execute({ node, input, session, context }) {
        const result = await this.evaluateCondition(node.condition, input, session, context);
        
        return {
            nextNode: result ? node.onTrue : node.onFalse
        };
    }

    async evaluateCondition(condition, input, session, context) {
        if (typeof condition === 'function') {
            return await condition(input, session, context);
        }

        if (typeof condition === 'object') {
            switch (condition.type) {
                case 'input_matches':
                    return this.matchesPattern(input, condition.pattern);
                case 'session_equals':
                    return this.getSessionValue(session, condition.key) === condition.value;
                case 'session_exists':
                    return this.getSessionValue(session, condition.key) !== undefined;
                case 'input_contains':
                    return input.toLowerCase().includes(condition.value.toLowerCase());
                default:
                    return false;
            }
        }

        return Boolean(condition);
    }

    matchesPattern(input, pattern) {
        if (typeof pattern === 'string') {
            return new RegExp(pattern, 'i').test(input);
        }
        if (pattern instanceof RegExp) {
            return pattern.test(input);
        }
        return false;
    }
}

class InputNodeExecutor extends BaseNodeExecutor {
    async execute({ node, input, session }) {
        // Validate input if validation rules exist
        if (node.validation) {
            const validationResult = this.validateInput(input, node.validation);
            if (!validationResult.isValid) {
                return {
                    response: validationResult.message,
                    action: 'validation_error',
                    nextNode: null // Stay on current node
                };
            }
        }

        // Store input in session
        if (node.variable) {
            this.setSessionValue(session, node.variable, input);
        }

        const message = node.successMessage || 
                       this.interpolateString(node.message, session) || 
                       "Thank you for your input.";

        return {
            response: message,
            action: 'input_collected',
            nextNode: node.next,
            data: { [node.variable]: input }
        };
    }

    validateInput(input, validation) {
        if (validation.required && !input.trim()) {
            return {
                isValid: false,
                message: validation.requiredMessage || "This field is required."
            };
        }

        if (validation.pattern && !new RegExp(validation.pattern).test(input)) {
            return {
                isValid: false,
                message: validation.patternMessage || "Invalid input format."
            };
        }

        if (validation.minLength && input.length < validation.minLength) {
            return {
                isValid: false,
                message: validation.minLengthMessage || `Input must be at least ${validation.minLength} characters.`
            };
        }

        if (validation.maxLength && input.length > validation.maxLength) {
            return {
                isValid: false,
                message: validation.maxLengthMessage || `Input must be no more than ${validation.maxLength} characters.`
            };
        }

        return { isValid: true };
    }

    setSessionValue(session, key, value) {
        const keys = key.split('.');
        let target = session.data;
        
        for (let i = 0; i < keys.length - 1; i++) {
            if (!target[keys[i]]) {
                target[keys[i]] = {};
            }
            target = target[keys[i]];
        }
        
        target[keys[keys.length - 1]] = value;
    }
}

class BranchNodeExecutor extends BaseNodeExecutor {
    async execute({ node, input, session, context }) {
        if (node.branches) {
            for (const branch of node.branches) {
                if (await this.evaluateBranchCondition(branch.condition, input, session, context)) {
                    return {
                        response: this.interpolateString(branch.message, session),
                        action: branch.action || 'branch_selected',
                        nextNode: branch.next,
                        data: branch.data || {}
                    };
                }
            }
        }

        // Default branch
        return {
            response: this.interpolateString(node.defaultMessage, session) || "I didn't understand that.",
            action: 'branch_default',
            nextNode: node.defaultNext
        };
    }

    async evaluateBranchCondition(condition, input, session, context) {
        // Reuse condition evaluation logic
        const conditionExecutor = new ConditionNodeExecutor();
        return await conditionExecutor.evaluateCondition(condition, input, session, context);
    }
}

class ActionNodeExecutor extends BaseNodeExecutor {
    async execute({ node, input, session, context }) {
        let actionResult = {};
        
        if (typeof node.action === 'function') {
            actionResult = await node.action(input, session, context);
        } else if (typeof node.action === 'object') {
            actionResult = await this.executeActionObject(node.action, input, session, context);
        }

        return {
            response: actionResult.response || this.interpolateString(node.message, session),
            action: actionResult.action || 'action_executed',
            nextNode: actionResult.nextNode || node.next,
            data: actionResult.data || {}
        };
    }

    async executeActionObject(actionConfig, input, session, context) {
        switch (actionConfig.type) {
            case 'set_variable':
                this.setSessionValue(session, actionConfig.variable, actionConfig.value);
                return { action: 'variable_set' };
                
            case 'api_call':
                return await this.makeApiCall(actionConfig, input, session);
                
            case 'delay':
                await new Promise(resolve => setTimeout(resolve, actionConfig.duration || 1000));
                return { action: 'delay_completed' };
                
            default:
                return { action: 'unknown_action' };
        }
    }

    setSessionValue(session, key, value) {
        const keys = key.split('.');
        let target = session.data;
        
        for (let i = 0; i < keys.length - 1; i++) {
            if (!target[keys[i]]) {
                target[keys[i]] = {};
            }
            target = target[keys[i]];
        }
        
        target[keys[keys.length - 1]] = value;
    }

    async makeApiCall(config, input, session) {
        // Simplified API call implementation
        try {
            const response = await fetch(config.url, {
                method: config.method || 'GET',
                headers: config.headers || {},
                body: config.body ? JSON.stringify(config.body) : undefined
            });
            
            const data = await response.json();
            return {
                action: 'api_success',
                data: data
            };
        } catch (error) {
            return {
                action: 'api_error',
                data: { error: error.message }
            };
        }
    }
}

class ApiNodeExecutor extends BaseNodeExecutor {
    async execute({ node, input, session, context }) {
        try {
            let apiResult;
            
            if (typeof node.apiFunction === 'function') {
                apiResult = await node.apiFunction(input, session, context);
            } else {
                apiResult = await this.makeApiCall(node, input, session);
            }

            // Store result in session if specified
            if (node.resultVariable) {
                this.setSessionValue(session, node.resultVariable, apiResult);
            }

            return {
                response: this.interpolateString(node.successMessage, session),
                action: node.action || 'api_success',
                nextNode: node.next,
                data: apiResult
            };
        } catch (error) {
            return {
                response: node.errorMessage || "API call failed.",
                action: 'api_error',
                nextNode: node.errorNext || node.next,
                data: { error: error.message }
            };
        }
    }

    setSessionValue(session, key, value) {
        const keys = key.split('.');
        let target = session.data;
        
        for (let i = 0; i < keys.length - 1; i++) {
            if (!target[keys[i]]) {
                target[keys[i]] = {};
            }
            target = target[keys[i]];
        }
        
        target[keys[keys.length - 1]] = value;
    }

    async makeApiCall(node, input, session) {
        const url = this.interpolateString(node.url, session);
        const headers = node.headers || {};
        const method = node.method || 'GET';
        let body = node.body;

        if (body && typeof body === 'object') {
            body = JSON.stringify(this.interpolateObject(body, session));
            headers['Content-Type'] = headers['Content-Type'] || 'application/json';
        }

        const response = await fetch(url, { method, headers, body });
        
        if (!response.ok) {
            throw new Error(`API call failed: ${response.status} ${response.statusText}`);
        }

        return await response.json();
    }

    interpolateObject(obj, session) {
        if (typeof obj === 'string') {
            return this.interpolateString(obj, session);
        }
        if (typeof obj === 'object' && obj !== null) {
            const result = {};
            for (const [key, value] of Object.entries(obj)) {
                result[key] = this.interpolateObject(value, session);
            }
            return result;
        }
        return obj;
    }
}

class CompositeNodeExecutor extends BaseNodeExecutor {
    async execute({ node, input, session, context, engine }) {
        const results = [];
        
        for (const component of node.components || []) {
            const executor = engine.getNodeExecutor(component.type);
            if (executor) {
                const result = await executor.execute({
                    node: component,
                    input,
                    session,
                    context,
                    engine
                });
                results.push(result);
            }
        }

        // Combine all responses
        const combinedResponse = results
            .filter(r => r.response)
            .map(r => r.response)
            .join('\n\n');

        return {
            response: combinedResponse,
            action: node.action || 'composite_completed',
            nextNode: node.next,
            data: { componentResults: results }
        };
    }
}

class LoopNodeExecutor extends BaseNodeExecutor {
    async execute({ node, input, session, context, engine }) {
        const maxIterations = node.maxIterations || 10;
        const results = [];
        
        for (let i = 0; i < maxIterations; i++) {
            // Check loop condition
            if (node.condition) {
                const conditionExecutor = new ConditionNodeExecutor();
                const shouldContinue = await conditionExecutor.evaluateCondition(
                    node.condition, input, session, context
                );
                if (!shouldContinue) break;
            }

            // Execute loop body
            if (node.bodyNode) {
                const bodyNode = node.bodyNode;
                const executor = engine.getNodeExecutor(bodyNode.type);
                if (executor) {
                    const result = await executor.execute({
                        node: bodyNode,
                        input,
                        session,
                        context,
                        engine
                    });
                    results.push(result);
                }
            }
        }

        return {
            response: node.completionMessage || "Loop completed.",
            action: 'loop_completed',
            nextNode: node.next,
            data: { iterations: results.length, results }
        };
    }
}

class SwitchNodeExecutor extends BaseNodeExecutor {
    async execute({ node, input, session, context, engine }) {
        const switchValue = this.getSwitchValue(node.switchOn, input, session);
        
        // Find matching case
        if (node.cases) {
            for (const switchCase of node.cases) {
                if (this.matchesCase(switchValue, switchCase.value)) {
                    return {
                        response: this.interpolateString(switchCase.message, session),
                        action: switchCase.action || 'case_matched',
                        nextNode: switchCase.next,
                        data: { matchedCase: switchCase.value }
                    };
                }
            }
        }

        // Default case
        return {
            response: this.interpolateString(node.defaultMessage, session) || "No matching case found.",
            action: 'default_case',
            nextNode: node.defaultNext
        };
    }

    getSwitchValue(switchOn, input, session) {
        if (switchOn === 'input') return input;
        if (typeof switchOn === 'string') return this.getSessionValue(session, switchOn);
        if (typeof switchOn === 'function') return switchOn(input, session);
        return switchOn;
    }

    matchesCase(value, caseValue) {
        if (typeof caseValue === 'string' || typeof caseValue === 'number') {
            return value === caseValue;
        }
        if (caseValue instanceof RegExp) {
            return caseValue.test(String(value));
        }
        if (Array.isArray(caseValue)) {
            return caseValue.includes(value);
        }
        return false;
    }
}

class PluginNodeExecutor extends BaseNodeExecutor {
    async execute({ node, input, session, context, engine }) {
        const pluginName = node.plugin;
        const plugin = engine.plugins.get(`custom.${pluginName}`);
        
        if (!plugin || !plugin.execute) {
            throw new Error(`Plugin '${pluginName}' not found or invalid`);
        }

        return await plugin.execute({ node, input, session, context, engine });
    }
}

/**
 * Tree Validator - Validates decision tree structure
 */
class TreeValidator {
    async validate(tree) {
        const errors = [];
        
        // Check required fields
        if (!tree.root) {
            errors.push("Tree must have a 'root' property");
        }
        
        if (!tree.nodes || typeof tree.nodes !== 'object') {
            errors.push("Tree must have a 'nodes' object");
        }
        
        // Check if root node exists
        if (tree.root && tree.nodes && !tree.nodes[tree.root]) {
            errors.push(`Root node '${tree.root}' not found in nodes`);
        }
        
        // Validate each node
        if (tree.nodes) {
            for (const [nodeId, node] of Object.entries(tree.nodes)) {
                const nodeErrors = this.validateNode(nodeId, node, tree.nodes);
                errors.push(...nodeErrors);
            }
        }
        
        // Check for unreachable nodes
        const reachableNodes = this.findReachableNodes(tree);
        const allNodes = Object.keys(tree.nodes || {});
        const unreachable = allNodes.filter(nodeId => !reachableNodes.has(nodeId));
        
        if (unreachable.length > 0) {
            errors.push(`Unreachable nodes found: ${unreachable.join(', ')}`);
        }
        
        return {
            isValid: errors.length === 0,
            errors
        };
    }
    
    validateNode(nodeId, node, allNodes) {
        const errors = [];
        
        if (!node.type) {
            errors.push(`Node '${nodeId}' missing 'type' property`);
        }
        
        // Type-specific validation
        switch (node.type) {
            case 'condition':
                if (!node.condition) {
                    errors.push(`Condition node '${nodeId}' missing 'condition' property`);
                }
                break;
                
            case 'input':
                if (!node.variable) {
                    errors.push(`Input node '${nodeId}' missing 'variable' property`);
                }
                break;
                
            case 'branch':
                if (!node.branches || !Array.isArray(node.branches)) {
                    errors.push(`Branch node '${nodeId}' missing 'branches' array`);
                }
                break;
        }
        
        // Check node references
        const references = this.getNodeReferences(node);
        for (const ref of references) {
            if (ref && !allNodes[ref]) {
                errors.push(`Node '${nodeId}' references non-existent node '${ref}'`);
            }
        }
        
        return errors;
    }
    
    getNodeReferences(node) {
        const refs = [];
        if (node.next) refs.push(node.next);
        if (node.onTrue) refs.push(node.onTrue);
        if (node.onFalse) refs.push(node.onFalse);
        if (node.errorNext) refs.push(node.errorNext);
        if (node.defaultNext) refs.push(node.defaultNext);
        
        if (node.branches) {
            for (const branch of node.branches) {
                if (branch.next) refs.push(branch.next);
            }
        }
        
        if (node.cases) {
            for (const switchCase of node.cases) {
                if (switchCase.next) refs.push(switchCase.next);
            }
        }
        
        return refs;
    }
    
    findReachableNodes(tree) {
        const reachable = new Set();
        const toVisit = [tree.root];
        
        while (toVisit.length > 0) {
            const nodeId = toVisit.pop();
            if (!nodeId || reachable.has(nodeId)) continue;
            
            reachable.add(nodeId);
            const node = tree.nodes[nodeId];
            if (node) {
                const refs = this.getNodeReferences(node);
                toVisit.push(...refs.filter(ref => ref && !reachable.has(ref)));
            }
        }
        
        return reachable;
    }
}

/**
 * Analytics Engine - Track conversation metrics and performance
 */
class AnalyticsEngine {
    constructor(config) {
        this.config = config;
        this.events = [];
        this.metrics = new Map();
    }
    
    track(event, data) {
        const eventRecord = {
            event,
            data,
            timestamp: new Date(),
            id: this.generateEventId()
        };
        
        this.events.push(eventRecord);
        this.updateMetrics(event, data);
        
        // Emit to external analytics if configured
        if (this.config.externalAnalytics) {
            this.sendToExternalAnalytics(eventRecord);
        }
    }
    
    updateMetrics(event, data) {
        // Update conversation metrics
        if (event === 'conversation.turn') {
            this.incrementMetric('total_conversations');
            this.updateAverageMetric('response_time', data.responseTime);
        }
        
        if (event === 'tree.completed') {
            this.incrementMetric('completed_conversations');
        }
        
        if (event === 'error') {
            this.incrementMetric('error_count');
        }
    }
    
    incrementMetric(name) {
        const current = this.metrics.get(name) || 0;
        this.metrics.set(name, current + 1);
    }
    
    updateAverageMetric(name, value) {
        const current = this.metrics.get(name) || { total: 0, count: 0 };
        current.total += value;
        current.count += 1;
        current.average = current.total / current.count;
        this.metrics.set(name, current);
    }
    
    generateEventId() {
        return `evt_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    }
    
    getMetrics() {
        return Object.fromEntries(this.metrics);
    }
    
    async sendToExternalAnalytics(event) {
        // Implementation for external analytics services
        if (this.config.externalAnalytics?.webhook) {
            try {
                await fetch(this.config.externalAnalytics.webhook, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(event)
                });
            } catch (error) {
                console.error('Failed to send analytics event:', error);
            }
        }
    }
}

/**
 * Event Bus - Handle internal events and plugin communication
 */
class EventBus {
    constructor() {
        this.listeners = new Map();
    }
    
    on(event, listener) {
        if (!this.listeners.has(event)) {
            this.listeners.set(event, []);
        }
        this.listeners.get(event).push(listener);
    }
    
    off(event, listener) {
        if (this.listeners.has(event)) {
            const listeners = this.listeners.get(event);
            const index = listeners.indexOf(listener);
            if (index > -1) {
                listeners.splice(index, 1);
            }
        }
    }
    
    emit(event, data) {
        if (this.listeners.has(event)) {
            const listeners = this.listeners.get(event);
            listeners.forEach(listener => {
                try {
                    listener(data);
                } catch (error) {
                    console.error(`Event listener error for ${event}:`, error);
                }
            });
        }
    }
}

/**
 * Tree Builder - Helper class for programmatically building trees
 */
class TreeBuilder {
    constructor(name) {
        this.tree = {
            name,
            metadata: {},
            nodes: {},
            root: null,
            triggers: {}
        };
        this.currentNodeId = null;
    }
    
    setMetadata(metadata) {
        this.tree.metadata = { ...this.tree.metadata, ...metadata };
        return this;
    }
    
    setTriggers(triggers) {
        this.tree.triggers = triggers;
        return this;
    }
    
    setRoot(nodeId) {
        this.tree.root = nodeId;
        return this;
    }
    
    addNode(nodeId, nodeConfig) {
        this.tree.nodes[nodeId] = nodeConfig;
        if (!this.tree.root) {
            this.tree.root = nodeId;
        }
        this.currentNodeId = nodeId;
        return this;
    }
    
    message(nodeId, text, next = null) {
        return this.addNode(nodeId, {
            type: 'message',
            message: text,
            next: next
        });
    }
    
    input(nodeId, message, variable, validation = null, next = null) {
        return this.addNode(nodeId, {
            type: 'input',
            message: message,
            variable: variable,
            validation: validation,
            next: next
        });
    }
    
    condition(nodeId, condition, onTrue, onFalse) {
        return this.addNode(nodeId, {
            type: 'condition',
            condition: condition,
            onTrue: onTrue,
            onFalse: onFalse
        });
    }
    
    branch(nodeId, message, branches, defaultMessage = null, defaultNext = null) {
        return this.addNode(nodeId, {
            type: 'branch',
            message: message,
            branches: branches,
            defaultMessage: defaultMessage,
            defaultNext: defaultNext
        });
    }
    
    action(nodeId, actionFunction, message = null, next = null) {
        return this.addNode(nodeId, {
            type: 'action',
            action: actionFunction,
            message: message,
            next: next
        });
    }
    
    api(nodeId, config, successMessage, errorMessage = null, next = null) {
        return this.addNode(nodeId, {
            type: 'api',
            ...config,
            successMessage: successMessage,
            errorMessage: errorMessage,
            next: next
        });
    }
    
    build() {
        return this.tree;
    }
}

// Export the main classes and utilities
if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
        DecisionTreeEngine,
        TreeBuilder,
        TreeValidator,
        AnalyticsEngine,
        EventBus,
        // Node Executors
        MessageNodeExecutor,
        ConditionNodeExecutor,
        InputNodeExecutor,
        BranchNodeExecutor,
        ActionNodeExecutor,
        ApiNodeExecutor,
        CompositeNodeExecutor,
        LoopNodeExecutor,
        SwitchNodeExecutor,
        PluginNodeExecutor
    };
}

// Browser compatibility
if (typeof window !== 'undefined') {
    window.DecisionTreeEngine = DecisionTreeEngine;
    window.TreeBuilder = TreeBuilder;
}

/**
 * ============================================================================
 * DOCUMENTATION AND USAGE EXAMPLES
 * ============================================================================
 */

/**
 * BASIC USAGE EXAMPLE
 * 
 * const engine = new DecisionTreeEngine({
 *     enableLogging: true,
 *     enableAnalytics: true
 * });
 * 
 * // Create a simple tree
 * const simpleTree = {
 *     name: 'greeting',
 *     root: 'welcome',
 *     triggers: {
 *         keywords: ['hello', 'hi', 'hey']
 *     },
 *     nodes: {
 *         welcome: {
 *             type: 'message',
 *             message: 'Hello! How can I help you today?',
 *             next: 'get_name'
 *         },
 *         get_name: {
 *             type: 'input',
 *             message: 'What\'s your name?',
 *             variable: 'userName',
 *             validation: {
 *                 required: true,
 *                 minLength: 2
 *             },
 *             next: 'personalized_response'
 *         },
 *         personalized_response: {
 *             type: 'message',
 *             message: 'Nice to meet you, {{userName}}! Is there anything specific I can help you with?',
 *             next: null
 *         }
 *     }
 * };
 * 
 * // Add tree to engine
 * await engine.createTree('greeting', simpleTree);
 * 
 * // Execute conversation
 * const response1 = await engine.execute('user123', 'hello');
 * console.log(response1.response); // "Hello! How can I help you today?"
 * 
 * const response2 = await engine.execute('user123', 'John');
 * console.log(response2.response); // "Nice to meet you, John! Is there anything specific I can help you with?"
 */

/**
 * ADVANCED TREE BUILDING EXAMPLE
 */
function createAdvancedTreeExample() {
    const builder = new TreeBuilder('customer_support')
        .setMetadata({
            description: 'Customer support decision tree',
            version: '1.0.0',
            author: 'Support Team'
        })
        .setTriggers({
            keywords: ['help', 'support', 'issue', 'problem']
        });
    
    // Build the tree using fluent API
    builder
        .message('welcome', 'Hello! I\'m here to help with any issues you\'re experiencing.', 'issue_type')
        .branch('issue_type', 'What type of issue are you having?', [
            {
                condition: { type: 'input_contains', value: 'billing' },
                message: 'I\'ll help you with billing issues.',
                next: 'billing_support'
            },
            {
                condition: { type: 'input_contains', value: 'technical' },
                message: 'Let me assist with technical problems.',
                next: 'technical_support'
            },
            {
                condition: { type: 'input_contains', value: 'account' },
                message: 'I can help with account-related questions.',
                next: 'account_support'
            }
        ], 'Could you please be more specific about your issue?', 'issue_type')
        .input('billing_support', 'Please provide your account number:', 'accountNumber', {
            required: true,
            pattern: '^[0-9]{8,12}'
        ,
            patternMessage: 'Please enter a valid account number (8-12 digits)'
        }, 'billing_lookup')
        .api('billing_lookup', {
            url: 'https://api.example.com/billing/{{accountNumber}}',
            method: 'GET',
            headers: { 'Authorization': 'Bearer {{apiToken}}' },
            resultVariable: 'billingInfo'
        }, 'I found your account. Your current balance is ${{billingInfo.balance}}.', 'billing_complete')
        .message('billing_complete', 'Is there anything else I can help you with regarding billing?', null);
    
    return builder.build();
}

/**
 * CUSTOM NODE EXECUTOR EXAMPLE
 */
class WeatherNodeExecutor extends BaseNodeExecutor {
    async execute({ node, input, session, context }) {
        try {
            // Get weather data (mock implementation)
            const location = node.location || this.getSessionValue(session, 'location') || 'New York';
            const weatherData = await this.fetchWeather(location);
            
            // Store in session
            this.setSessionValue(session, 'weather', weatherData);
            
            const message = `The weather in ${location} is ${weatherData.condition} with a temperature of ${weatherData.temperature}°F.`;
            
            return {
                response: message,
                action: 'weather_retrieved',
                nextNode: node.next,
                data: weatherData
            };
        } catch (error) {
            return {
                response: 'Sorry, I couldn\'t retrieve weather information right now.',
                action: 'weather_error',
                nextNode: node.errorNext || node.next
            };
        }
    }
    
    async fetchWeather(location) {
        // Mock weather API call
        return {
            location: location,
            condition: 'sunny',
            temperature: 72,
            humidity: 45
        };
    }
    
    setSessionValue(session, key, value) {
        const keys = key.split('.');
        let target = session.data;
        
        for (let i = 0; i < keys.length - 1; i++) {
            if (!target[keys[i]]) {
                target[keys[i]] = {};
            }
            target = target[keys[i]];
        }
        
        target[keys[keys.length - 1]] = value;
    }
}

/**
 * COMPLETE INTEGRATION EXAMPLE
 */
async function demonstrateFullIntegration() {
    // Initialize engine with configuration
    const engine = new DecisionTreeEngine({
        enableLogging: true,
        enableAnalytics: true,
        sessionTimeout: 1800000,
        externalAnalytics: {
            webhook: 'https://analytics.example.com/events'
        }
    });
    
    // Register custom node executor
    engine.registerPlugin('node.weather', new WeatherNodeExecutor());
    
    // Add middleware for input preprocessing
    engine.addMiddleware('preprocess', async (input, session, context) => {
        // Normalize input
        return input.trim().toLowerCase();
    });
    
    // Add middleware for response post-processing
    engine.addMiddleware('postprocess', async (result, session, context) => {
        // Add timestamp to all responses
        result.timestamp = new Date().toISOString();
        return result;
    });
    
    // Create complex tree
    const complexTree = {
        name: 'multi_service_bot',
        root: 'main_menu',
        triggers: {
            keywords: ['start', 'begin', 'menu']
        },
        nodes: {
            main_menu: {
                type: 'branch',
                message: 'Welcome! I can help you with weather, calculations, or general questions. What would you like to do?',
                branches: [
                    {
                        condition: { type: 'input_contains', value: 'weather' },
                        message: 'Great! I\'ll help you with weather information.',
                        next: 'weather_location'
                    },
                    {
                        condition: { type: 'input_contains', value: 'calculate' },
                        message: 'I can help with calculations.',
                        next: 'calculator'
                    },
                    {
                        condition: { type: 'input_contains', value: 'question' },
                        message: 'I\'m ready to answer your questions.',
                        next: 'qa_mode'
                    }
                ],
                defaultMessage: 'I can help with weather, calculations, or answering questions. What interests you?',
                defaultNext: 'main_menu'
            },
            weather_location: {
                type: 'input',
                message: 'Which city would you like weather information for?',
                variable: 'location',
                validation: {
                    required: true,
                    minLength: 2
                },
                next: 'get_weather'
            },
            get_weather: {
                type: 'weather',
                next: 'weather_followup'
            },
            weather_followup: {
                type: 'condition',
                condition: async (input, session) => {
                    return input.includes('more') || input.includes('detail');
                },
                onTrue: 'detailed_weather',
                onFalse: 'main_menu'
            },
            detailed_weather: {
                type: 'message',
                message: 'Here are more details: Humidity is {{weather.humidity}}%. Would you like information about another city?',
                next: 'main_menu'
            },
            calculator: {
                type: 'composite',
                components: [
                    {
                        type: 'message',
                        message: 'I can perform basic calculations.'
                    },
                    {
                        type: 'input',
                        message: 'Enter your calculation (e.g., "2 + 2"):',
                        variable: 'calculation'
                    }
                ],
                next: 'perform_calculation'
            },
            perform_calculation: {
                type: 'action',
                action: async (input, session) => {
                    try {
                        // Simple calculation parser (unsafe - use proper library in production)
                        const calculation = session.data.calculation;
                        const result = eval(calculation.replace(/[^0-9+\-*/.() ]/g, ''));
                        return {
                            response: `The result is: ${result}`,
                            data: { calculationResult: result }
                        };
                    } catch (error) {
                        return {
                            response: 'Sorry, I couldn\'t calculate that. Please use basic math operations (+, -, *, /).',
                            action: 'calculation_error'
                        };
                    }
                },
                next: 'main_menu'
            },
            qa_mode: {
                type: 'loop',
                condition: async (input, session) => {
                    return !input.includes('done') && !input.includes('stop');
                },
                maxIterations: 5,
                bodyNode: {
                    type: 'composite',
                    components: [
                        {
                            type: 'input',
                            message: 'What\'s your question? (say "done" to finish)',
                            variable: 'question'
                        },
                        {
                            type: 'action',
                            action: async (input, session) => {
                                const question = session.data.question;
                                // Mock Q&A response
                                const responses = [
                                    'That\'s an interesting question!',
                                    'I\'d need more context to answer that properly.',
                                    'Great question! Here\'s what I think...',
                                    'Let me help you with that.'
                                ];
                                const response = responses[Math.floor(Math.random() * responses.length)];
                                return { response };
                            }
                        }
                    ]
                },
                completionMessage: 'Thanks for your questions!',
                next: 'main_menu'
            }
        }
    };
    
    // Add tree to engine
    await engine.createTree('multi_service_bot', complexTree);
    
    // Simulate conversation
    console.log('=== Decision Tree Engine Demo ===');
    
    const sessionId = 'demo_session_' + Date.now();
    
    // Start conversation
    let response = await engine.execute(sessionId, 'start');
    console.log('Bot:', response.response);
    
    // Weather flow
    response = await engine.execute(sessionId, 'I want weather information');
    console.log('Bot:', response.response);
    
    response = await engine.execute(sessionId, 'London');
    console.log('Bot:', response.response);
    
    // Back to main menu
    response = await engine.execute(sessionId, 'no thanks');
    console.log('Bot:', response.response);
    
    // Calculator flow
    response = await engine.execute(sessionId, 'I need to calculate something');
    console.log('Bot:', response.response);
    
    response = await engine.execute(sessionId, '15 * 4');
    console.log('Bot:', response.response);
    
    // Get analytics
    const metrics = engine.analytics.getMetrics();
    console.log('Analytics:', metrics);
    
    return engine;
}

/**
 * YAML INTEGRATION EXAMPLE
 */
class YamlTreeLoader {
    static async loadFromYaml(yamlContent) {
        // In a real implementation, you'd use a YAML parser like js-yaml
        // This is a simplified example showing the structure
        
        const parsedYaml = {
            decision_trees: {
                customer_service: {
                    metadata: {
                        name: "Customer Service",
                        version: "1.0.0"
                    },
                    triggers: {
                        keywords: ["help", "support"]
                    },
                    root: "greeting",
                    nodes: {
                        greeting: {
                            type: "message",
                            message: "Hello! How can I help you today?",
                            next: "main_options"
                        },
                        main_options: {
                            type: "branch",
                            message: "Please choose an option:",
                            branches: [
                                {
                                    condition: {
                                        type: "input_contains",
                                        value: "billing"
                                    },
                                    message: "I'll help with billing.",
                                    next: "billing_flow"
                                }
                            ]
                        }
                    }
                }
            }
        };
        
        const trees = [];
        for (const [name, config] of Object.entries(parsedYaml.decision_trees)) {
            trees.push({ name, config });
        }
        
        return trees;
    }
}

/**
 * ERROR HANDLING EXAMPLES
 */
class CustomErrorHandler {
    static handleValidationError(error, context) {
        return {
            response: "I noticed there's an issue with your input. Could you please try again?",
            action: 'validation_error',
            error: error.message
        };
    }
    
    static handleNodeExecutionError(error, nodeId, context) {
        console.error(`Node ${nodeId} execution failed:`, error);
        return {
            response: "I encountered a technical issue. Let me try to help you in a different way.",
            action: 'node_error',
            error: error.message
        };
    }
    
    static handleApiError(error, context) {
        return {
            response: "I'm having trouble connecting to our systems right now. Please try again in a moment.",
            action: 'api_error',
            error: error.message
        };
    }
}

// Usage example with error handling
async function createEngineWithErrorHandling() {
    const engine = new DecisionTreeEngine();
    
    // Add global error handlers
    engine.eventBus.on('error.validation', CustomErrorHandler.handleValidationError);
    engine.eventBus.on('error.node_execution', CustomErrorHandler.handleNodeExecutionError);
    engine.eventBus.on('error.api', CustomErrorHandler.handleApiError);
    
    return engine;
}

/**
 * PERFORMANCE OPTIMIZATION EXAMPLES
 */
class PerformanceOptimizer {
    static createOptimizedEngine() {
        return new DecisionTreeEngine({
            // Enable caching for condition evaluations
            enableConditionCaching: true,
            
            // Limit session data size
            maxSessionDataSize: 1000,
            
            // Enable compression for large trees
            enableCompression: true,
            
            // Batch analytics events
            analyticsBatchSize: 100
        });
    }
    
    static addPerformanceMiddleware(engine) {
        // Add timing middleware
        engine.addMiddleware('preprocess', async (input, session, context) => {
            context.startTime = Date.now();
            return input;
        });
        
        engine.addMiddleware('postprocess', async (result, session, context) => {
            const responseTime = Date.now() - context.startTime;
            result.metadata = result.metadata || {};
            result.metadata.responseTime = responseTime;
            
            // Track slow responses
            if (responseTime > 1000) {
                console.warn(`Slow response detected: ${responseTime}ms`);
            }
            
            return result;
        });
    }
}

// Uncomment to run the demo
// demonstrateFullIntegration();