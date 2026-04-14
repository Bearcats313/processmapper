import React, { useEffect, useState, useCallback } from 'react';
import ReactFlow, { Background, Controls, applyNodeChanges, applyEdgeChanges } from 'reactflow';
import 'reactflow/dist/style.css';
import ELK from 'elkjs/lib/elk.bundled.js';

const elk = new ELK();

// --- 1. THE TEXT PARSER ---
function parseTextToElk(text) {
  const lanes = {}; 
  const nodes = {}; 
  const edges = []; 
  let currentLane = "Default";

  // Helper to turn "Ready for install!" into a safe ID "ready_for_install"
  const getId = (name) => name.toLowerCase().replace(/[^a-z0-9]/g, '_');

  const lines = text.split('\n');
  lines.forEach(line => {
    line = line.trim();
    if (!line || line.startsWith('//')) return; // Skip empty lines and comments

    // Check for Lane declaration: Lane IPM {
    const laneMatch = line.match(/^Lane\s+(.+)\s*\{?$/i);
    if (laneMatch) {
      currentLane = laneMatch[1].trim();
      if (!lanes[currentLane]) lanes[currentLane] = [];
      return;
    }
    if (line === '}') {
      currentLane = "Default";
      return;
    }

    // Check for connections: [Source] -> (Target)
    const edgeRegex = /([\[\(\{])(.*?)([\]\)\}])\s*->\s*([\[\(\{])(.*?)([\]\)\}])/;
    const match = line.match(edgeRegex);

    if (match) {
      const [ , srcOpen, srcLabel, , tgtOpen, tgtLabel ] = match;
      const srcId = getId(srcLabel);
      const tgtId = getId(tgtLabel);

      // Determine shape based on the bracket type
      const getShape = (char) => char === '(' ? 'pill' : char === '{' ? 'dashed' : 'box';

      // Register Source Node
      if (!nodes[srcId]) {
        nodes[srcId] = { id: srcId, label: srcLabel.trim(), shape: getShape(srcOpen) };
        if (currentLane !== "Default" && !lanes[currentLane].includes(srcId)) lanes[currentLane].push(srcId);
      }
      
      // Register Target Node
      if (!nodes[tgtId]) {
        nodes[tgtId] = { id: tgtId, label: tgtLabel.trim(), shape: getShape(tgtOpen) };
        if (currentLane !== "Default" && !lanes[currentLane].includes(tgtId)) lanes[currentLane].push(tgtId);
      }

      // Add Edge
      edges.push({ id: `e_${srcId}_${tgtId}`, sources: [srcId], targets: [tgtId] });
    }
  });

  // Build the final ELK JSON structure
  const elkChildren = Object.keys(lanes).map((laneName) => ({
    id: `lane_${getId(laneName)}`,
    width: 1000,
    layoutOptions: {
      "elk.algorithm": "layered",
      "elk.direction": "RIGHT",
      "elk.padding": "[top=60,left=20,bottom=20,right=20]"
    },
    labels: [{ text: laneName }],
    children: lanes[laneName].map(nodeId => {
      const n = nodes[nodeId];
      return {
        id: n.id,
        width: n.shape === 'pill' ? 140 : 180, 
        height: n.shape === 'pill' ? 60 : 80,
        labels: [{ text: n.label }],
        shape: n.shape
      };
    })
  }));

  return {
    id: "root",
    layoutOptions: {
      "elk.algorithm": "layered",
      "elk.direction": "DOWN",
      "elk.edgeRouting": "ORTHOGONAL",
      "elk.hierarchyHandling": "INCLUDE_CHILDREN",
      "elk.spacing.nodeNode": "40"
    },
    children: elkChildren,
    edges: edges
  };
}


// --- 2. THE REACT APPLICATION ---
export default function App() {
  const [nodes, setNodes] = useState([]);
  const [edges, setEdges] = useState([]);
  
  // The default text loaded into the editor
  const [editorText, setEditorText] = useState(`Lane IPM {
  (Ready for install) -> [Creates System asset]
  [Creates System asset] -> [Creates main work order]
  [IPM reviews information] -> (Case closed)
}

Lane System {
  [Warranty end dates updated] -> [System config updated]
}

Lane FSE {
  [Arrives on site] -> [Unboxes all assets]
  [Unboxes all assets] -> [Creates child work orders]
  {Conducts installation} -> [Completes service]
}

// Cross-lane connections
[Creates main work order] -> [Arrives on site]
[Completes service] -> [IPM reviews information]
[Completes service] -> [Warranty end dates updated]`);

  const onNodesChange = useCallback((changes) => setNodes((nds) => applyNodeChanges(changes, nds)), []);
  const onEdgesChange = useCallback((changes) => setEdges((eds) => applyEdgeChanges(changes, eds)), []);

  // Re-run ELK layout whenever the editor text changes
  useEffect(() => {
    const getLayout = async () => {
      try {
        const generatedElkGraph = parseTextToElk(editorText);
        
        // If the parser didn't find any lanes yet, clear the canvas to prevent crash
        if (!generatedElkGraph.children.length) return; 

        const layout = await elk.layout(generatedElkGraph);
        const rfNodes = [];

        const processNode = (node, parentId = null) => {
          let borderRadius = '8px';
          let borderStyle = 'solid';
          
          if (node.shape === 'pill') borderRadius = '30px';
          if (node.shape === 'dashed') borderStyle = 'dashed';

          const rfNode = {
            id: node.id,
            position: { x: node.x, y: node.y },
            data: { label: node.labels?.[0]?.text || node.id },
          };

          if (parentId) {
            rfNode.parentNode = parentId;
            rfNode.extent = 'parent';
            rfNode.style = {
              width: node.width,
              height: node.height,
              backgroundColor: '#fff',
              border: `2px ${borderStyle} #1155cc`,
              borderRadius: borderRadius,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '12px',
              fontWeight: '600',
              color: '#1155cc',
              padding: '10px',
              textAlign: 'center',
              whiteSpace: 'pre-line' 
            };
          } else if (node.children) {
            rfNode.type = 'group';
            rfNode.style = {
              width: node.width,
              height: node.height,
              backgroundColor: 'rgba(240, 248, 255, 0.4)', 
              border: '2px solid #666',
              fontSize: '18px',
              fontWeight: 'bold',
              color: '#333',
              paddingTop: '20px' 
            };
          }

          rfNodes.push(rfNode);

          if (node.children) {
            node.children.forEach((child) => processNode(child, node.id));
          }
        };

        layout.children.forEach((child) => processNode(child));

        const rfEdges = generatedElkGraph.edges.map((edge) => ({
          id: edge.id,
          source: edge.sources[0],
          target: edge.targets[0],
          type: 'smoothstep',
          animated: true,
          style: { stroke: '#4A86E8', strokeWidth: 2 }
        }));

        setNodes(rfNodes);
        setEdges(rfEdges);
      } catch (error) {
        console.error("ELK Layout Error:", error);
      }
    };

    // Debounce slightly to prevent lag while typing
    const timer = setTimeout(() => getLayout(), 300);
    return () => clearTimeout(timer);

  }, [editorText]); // Trigger this effect whenever editorText changes

  return (
    <div style={{ display: 'flex', width: '100vw', height: '100vh' }}>
      
      {/* LEFT COLUMN: TEXT EDITOR */}
      <div style={{ width: '30%', height: '100%', borderRight: '2px solid #ccc', backgroundColor: '#1e1e1e', padding: '20px' }}>
        <h3 style={{ color: '#fff', marginTop: 0, fontFamily: 'sans-serif' }}>Process Markup</h3>
        <textarea 
          style={{ width: '100%', height: 'calc(100% - 40px)', backgroundColor: '#1e1e1e', color: '#d4d4d4', border: 'none', outline: 'none', resize: 'none', fontFamily: 'monospace', fontSize: '14px', lineHeight: '1.5' }}
          value={editorText}
          onChange={(e) => setEditorText(e.target.value)}
          spellCheck="false"
        />
      </div>

      {/* RIGHT COLUMN: REACT FLOW CANVAS */}
      <div style={{ width: '70%', height: '100%', backgroundColor: '#f4f6f8' }}>
        <ReactFlow nodes={nodes} edges={edges} onNodesChange={onNodesChange} onEdgesChange={onEdgesChange} fitView>
          <Background color="#ccc" gap={20} />
          <Controls />
        </ReactFlow>
      </div>

    </div>
  );
}